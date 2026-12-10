
-- Keep rate checks independent of the number of requests in the window.
create table public.ai_quota_buckets(
 provider text not null references public.ai_capacity(provider),
 bucket_seconds integer not null check(bucket_seconds in (1,3600)),
 bucket_start timestamptz not null,
 requests bigint not null check(requests>=0),tokens bigint not null check(tokens>=0),
 primary key(provider,bucket_seconds,bucket_start)
);
alter table public.ai_quota_buckets enable row level security;
revoke all on public.ai_quota_buckets from public,anon,authenticated;
grant select,insert,update,delete on public.ai_quota_buckets to service_role;
-- Synchronize with active admissions while initializing the aggregate.
lock table public.ai_capacity in access exclusive mode;
insert into public.ai_quota_buckets(provider,bucket_seconds,bucket_start,requests,tokens)
 select provider,1,date_trunc('second',admitted_at),count(*),sum(tokens) from public.ai_attempts where admitted_at>clock_timestamp()-interval '5 minutes' group by 1,2,3
 union all select provider,3600,date_trunc('hour',admitted_at),count(*),sum(tokens) from public.ai_attempts where admitted_at>clock_timestamp()-interval '24 hours' group by 1,2,3;
create or replace function public.stage21_admit(p_user uuid,p_request uuid,p_tokens bigint) returns jsonb language plpgsql security invoker set search_path='' as $$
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
  delete from public.ai_quota_buckets where provider=c.provider and ((bucket_seconds=1 and bucket_start<ts-interval '5 minutes') or (bucket_seconds=3600 and bucket_start<ts-interval '26 hours'));
  update public.ai_capacity set last_cleanup=ts where provider=c.provider;
 end if;
 select * into j from public.ai_admission where request_id=p_request;
 if not found then
  if (select count(*) from public.ai_admission where provider=c.provider and state='waiting' and expires_at>ts)>=c.max_waiting then return jsonb_build_object('state','full','retry_ms',5000);end if;
  insert into public.ai_admission(request_id,provider,tokens,state,queued_at,ready_at,expires_at) values(p_request,c.provider,p_tokens,'waiting',ts,ts,ts+interval '30 seconds') returning * into j;
 end if;
 if j.tokens<>p_tokens then return jsonb_build_object('state','invalid');end if;
 if j.expires_at<=ts or j.state='finished' then return jsonb_build_object('state','expired');end if;
 if j.state='active' then return jsonb_build_object('state','already_active');end if;
 if c.blocked_until>ts then return jsonb_build_object('state','waiting','retry_ms',least(10000,greatest(1000,ceil(extract(epoch from c.blocked_until-ts)*1000))));end if;
 select request_id into head from public.ai_admission where provider=c.provider and state='waiting' and expires_at>ts and ready_at<=ts order by queued_at,request_id limit 1;
 if head is distinct from p_request then return jsonb_build_object('state','waiting','retry_ms',1500);end if;
 if c.next_start>ts then return jsonb_build_object('state','waiting','retry_ms',least(5000,greatest(100,ceil(extract(epoch from c.next_start-ts)*1000))));end if;
 if (select count(*) from public.ai_admission where provider=c.provider and state='active' and expires_at>ts)>=c.max_parallel then return jsonb_build_object('state','waiting','retry_ms',1500);end if;
 select coalesce(sum(requests),0),coalesce(sum(tokens),0) into n,used from public.ai_quota_buckets where provider=c.provider and bucket_seconds=1 and bucket_start>=date_trunc('second',ts-interval '60 seconds');
 if n>=cap_rpm or used+p_tokens>cap_tpm then return jsonb_build_object('state','waiting','retry_ms',3000);end if;
 if cap_rpd is not null then
  select coalesce(sum(requests),0) into daily from public.ai_quota_buckets where provider=c.provider and bucket_seconds=3600 and bucket_start>=date_trunc('hour',ts-interval '24 hours');
  if daily>=cap_rpd then return jsonb_build_object('state','daily_limit');end if;
 end if;
 update public.ai_admission set state='active',expires_at=ts+interval '180 seconds',attempts=attempts+1 where request_id=p_request returning * into j;
 insert into public.ai_attempts(request_id,attempt,provider,tokens,admitted_at) values(p_request,j.attempts,c.provider,p_tokens,ts);
 insert into public.ai_quota_buckets(provider,bucket_seconds,bucket_start,requests,tokens) values(c.provider,1,date_trunc('second',ts),1,p_tokens),(c.provider,3600,date_trunc('hour',ts),1,p_tokens)
 on conflict(provider,bucket_seconds,bucket_start) do update set requests=ai_quota_buckets.requests+excluded.requests,tokens=ai_quota_buckets.tokens+excluded.tokens;
 update public.ai_capacity set next_start=ts+make_interval(secs=>60.0/cap_rpm) where provider=c.provider;
 return jsonb_build_object('state','admitted','attempt',j.attempts);
end$$;