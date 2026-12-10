
-- All capacity is shared by provider/account, not by API key or server instance.
create table public.ai_capacity (
 provider text primary key check(provider in ('gemini','openai')),
 enabled boolean not null default false,
 rpm integer check(rpm between 1 and 1000000),
 tpm bigint check(tpm between 1 and 100000000000),
 rpd integer check(rpd between 1 and 100000000),
 max_parallel integer not null default 8 check(max_parallel between 1 and 10000),
 max_waiting integer not null default 32 check(max_waiting between 1 and 10000),
 headroom integer not null default 80 check(headroom between 1 and 100),
 blocked_until timestamptz not null default '-infinity',
 next_start timestamptz not null default '-infinity',
 consecutive_failures integer not null default 0,
 last_cleanup timestamptz not null default '-infinity',
 check(not enabled or (rpm is not null and tpm is not null))
);
insert into public.ai_capacity(provider) values('gemini'),('openai');
create table public.ai_admission (
 request_id uuid primary key references public.ai_requests(id) on delete cascade,
 provider text not null references public.ai_capacity(provider),
 tokens bigint not null check(tokens>0),
 state text not null check(state in ('waiting','active','finished')),
 queued_at timestamptz not null default clock_timestamp(),
 expires_at timestamptz not null,
 ready_at timestamptz not null default clock_timestamp(),
 attempts integer not null default 0
);
create index ai_admission_queue on public.ai_admission(provider,state,queued_at,request_id);
create index ai_admission_expiry on public.ai_admission(provider,expires_at);
create table public.ai_attempts (
 request_id uuid not null references public.ai_requests(id) on delete cascade,
 attempt integer not null, provider text not null references public.ai_capacity(provider),
 tokens bigint not null check(tokens>0), admitted_at timestamptz not null,
 primary key(request_id,attempt)
);
create index ai_attempts_window on public.ai_attempts(provider,admitted_at);
do $$declare t text;begin
 foreach t in array array['ai_capacity','ai_admission','ai_attempts'] loop
 execute format('alter table public.%I enable row level security',t);
 execute format('revoke all on public.%I from public,anon,authenticated',t);
 execute format('grant select,insert,update,delete on public.%I to service_role',t);
 end loop;
end$$;
create function public.stage21_admit(p_user uuid,p_request uuid,p_tokens bigint) returns jsonb language plpgsql security invoker set search_path='' as $$
declare r public.ai_requests%rowtype; c public.ai_capacity%rowtype; j public.ai_admission%rowtype; ts timestamptz; n bigint; used bigint; daily bigint; cap_rpm bigint; cap_tpm bigint; cap_rpd bigint; wait_ms integer; head uuid;
begin
 select * into r from public.ai_requests where id=p_request and user_id=p_user;
 if not found or r.status<>'running' or r.cancel_requested then return jsonb_build_object('state','cancelled');end if;
 select * into c from public.ai_capacity where provider=r.provider for update;
 ts:=clock_timestamp();
 if not found or not c.enabled then return jsonb_build_object('state','unconfigured');end if;
 cap_rpm:=greatest(1,floor(c.rpm::numeric*c.headroom/100));
 cap_tpm:=greatest(1,floor(c.tpm::numeric*c.headroom/100));
 cap_rpd:=case when c.rpd is null then null else greatest(1,floor(c.rpd::numeric*c.headroom/100)) end;
 if p_tokens<=0 or p_tokens>cap_tpm then return jsonb_build_object('state','too_large');end if;
 if c.last_cleanup<ts-interval '5 minutes' then
  delete from public.ai_attempts where provider=c.provider and admitted_at<ts-interval '24 hours';
  delete from public.ai_admission where provider=c.provider and expires_at<ts-interval '1 hour';
  update public.ai_capacity set last_cleanup=ts where provider=c.provider;
 end if;
 select * into j from public.ai_admission where request_id=p_request;
 if not found then
  if (select count(*) from public.ai_admission where provider=c.provider and state='waiting' and expires_at>ts)>=c.max_waiting then return jsonb_build_object('state','full','retry_ms',5000);end if;
  insert into public.ai_admission(request_id,provider,tokens,state,expires_at) values(p_request,c.provider,p_tokens,'waiting',ts+interval '30 seconds') returning * into j;
 end if;
 if j.tokens<>p_tokens then return jsonb_build_object('state','invalid');end if;
 if j.expires_at<=ts or j.state='finished' then return jsonb_build_object('state','expired');end if;
 if j.state='active' then return jsonb_build_object('state','already_active');end if;
 if c.blocked_until>ts then return jsonb_build_object('state','waiting','retry_ms',least(10000,greatest(1000,ceil(extract(epoch from c.blocked_until-ts)*1000))));end if;
 select request_id into head from public.ai_admission where provider=c.provider and state='waiting' and expires_at>ts and ready_at<=ts order by queued_at,request_id limit 1;
 if head is distinct from p_request then return jsonb_build_object('state','waiting','retry_ms',1500);end if;
 if c.next_start>ts then return jsonb_build_object('state','waiting','retry_ms',least(5000,greatest(100,ceil(extract(epoch from c.next_start-ts)*1000))));end if;
 if (select count(*) from public.ai_admission where provider=c.provider and state='active' and expires_at>ts)>=c.max_parallel then return jsonb_build_object('state','waiting','retry_ms',1500);end if;
 select count(*),coalesce(sum(tokens),0) into n,used from public.ai_attempts where provider=c.provider and admitted_at>ts-interval '60 seconds';
 if n>=cap_rpm or used+p_tokens>cap_tpm then return jsonb_build_object('state','waiting','retry_ms',3000);end if;
 if cap_rpd is not null then
  select count(*) into daily from public.ai_attempts where provider=c.provider and admitted_at>ts-interval '24 hours';
  if daily>=cap_rpd then return jsonb_build_object('state','daily_limit');end if;
 end if;
 update public.ai_admission set state='active',expires_at=ts+interval '180 seconds',attempts=attempts+1 where request_id=p_request returning * into j;
 insert into public.ai_attempts(request_id,attempt,provider,tokens,admitted_at) values(p_request,j.attempts,c.provider,p_tokens,ts);
 update public.ai_capacity set next_start=ts+make_interval(secs=>60.0/cap_rpm) where provider=c.provider;
 return jsonb_build_object('state','admitted','attempt',j.attempts);
end$$;
create function public.stage21_feedback(p_user uuid,p_request uuid,p_result text,p_retry boolean,p_delay_ms integer default 0) returns void language plpgsql security invoker set search_path='' as $$
declare j public.ai_admission%rowtype; c public.ai_capacity%rowtype; ts timestamptz; seconds double precision; failures integer;
begin
 select a.* into j from public.ai_admission a join public.ai_requests r on r.id=a.request_id where a.request_id=p_request and r.user_id=p_user;
 if not found then return;end if;
 select * into c from public.ai_capacity where provider=j.provider for update;
 select * into j from public.ai_admission where request_id=p_request;
 if not found or j.state<>'active' then return;end if;
 ts:=clock_timestamp();
 if p_result='success' then
  update public.ai_capacity set consecutive_failures=0 where provider=c.provider;
 elsif p_result in ('rate','unavailable') then
  failures:=least(c.consecutive_failures+1,20);
  seconds:=case when p_result='rate' then greatest(2,least(3600,p_delay_ms/1000.0)) when failures>=3 then 15 else 0 end;
  update public.ai_capacity set consecutive_failures=failures,blocked_until=greatest(blocked_until,ts+make_interval(secs=>seconds)) where provider=c.provider;
 end if;
 if p_retry and p_result='rate' and j.attempts<3 then
  update public.ai_admission set state='waiting',queued_at=ts,ready_at=ts+make_interval(secs=>greatest(1,least(30,p_delay_ms/1000.0))),expires_at=ts+interval '30 seconds' where request_id=p_request;
 else
  update public.ai_admission set state='finished',expires_at=ts where request_id=p_request;
 end if;
end$$;
create function public.stage21_release(p_user uuid,p_request uuid) returns void language plpgsql security invoker set search_path='' as $$
declare pr text;
begin
 select a.provider into pr from public.ai_admission a join public.ai_requests r on r.id=a.request_id where a.request_id=p_request and r.user_id=p_user;
 if pr is null then return;end if;
 perform 1 from public.ai_capacity where provider=pr for update;
 update public.ai_admission set state='finished',expires_at=clock_timestamp() where request_id=p_request and state<>'finished';
end$$;
revoke all on function public.stage21_admit(uuid,uuid,bigint),public.stage21_feedback(uuid,uuid,text,boolean,integer),public.stage21_release(uuid,uuid) from public,anon,authenticated;
grant execute on function public.stage21_admit(uuid,uuid,bigint),public.stage21_feedback(uuid,uuid,text,boolean,integer),public.stage21_release(uuid,uuid) to service_role;
