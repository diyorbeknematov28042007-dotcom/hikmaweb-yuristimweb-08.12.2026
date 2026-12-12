-- Durable bot jobs. A claimed request is never automatically re-run after an ambiguous interruption.
create table public.bot_queue_config(singleton boolean primary key default true check(singleton),enabled boolean not null default false);
insert into public.bot_queue_config values(true,false);
create table public.bot_jobs(
 id uuid primary key default gen_random_uuid(),
 update_id bigint not null unique check(update_id>=0),
 user_id uuid not null references public.profiles(id) on delete cascade,
 telegram_id bigint not null check(telegram_id>0),
 question text check(char_length(question)<=12000),
 lang text not null check(lang in ('uz','ru','en')),
 state text not null default 'queued' check(state in ('queued','running','completed','failed','expired','interrupted')),
 delivery text not null default 'pending' check(delivery in ('pending','sent','failed','unknown','skipped')),
 created_at timestamptz not null default now(),
 expires_at timestamptz not null default now()+interval '10 minutes',
 started_at timestamptz,
 lease_until timestamptz,
 finished_at timestamptz,
 error_code text
);
create index bot_jobs_queue on public.bot_jobs(created_at,id) where state='queued';
create index bot_jobs_owner on public.bot_jobs(user_id,created_at desc);
create unique index bot_jobs_one_pending on public.bot_jobs(user_id) where state in ('queued','running');
alter table public.bot_jobs enable row level security;
alter table public.bot_queue_config enable row level security;
revoke all on public.bot_jobs,public.bot_queue_config from public,anon,authenticated;
grant select,insert,update,delete on public.bot_jobs to service_role;
grant select,update on public.bot_queue_config to service_role;
create function public.stage56_sweep() returns integer language plpgsql security invoker set search_path='' as $$
declare a integer;b integer;
begin
 update public.bot_jobs set state='expired',question=null,delivery='skipped',finished_at=now(),error_code='queue_expired' where state='queued' and expires_at<=now();
 get diagnostics a=row_count;
 update public.bot_jobs set state='interrupted',question=null,delivery='unknown',finished_at=now(),error_code='execution_unknown' where state='running' and lease_until<=now();
 get diagnostics b=row_count;
 return a+b;
end$$;
create function public.stage56_enqueue(p_user uuid,p_telegram bigint,p_update bigint,p_question text,p_lang text) returns text language plpgsql security invoker set search_path='' as $$
begin
 perform pg_advisory_xact_lock(hashtextextended('yuristim-bot-queue',56));
 if not exists(select 1 from public.bot_queue_config where singleton and enabled) then return 'disabled';end if;
 if p_update<0 or p_question is null or char_length(trim(p_question)) not between 1 and 12000 or p_lang not in ('uz','ru','en') or not exists(select 1 from public.profiles where id=p_user and telegram_id=p_telegram and onboarding_completed) then return 'invalid';end if;
 perform public.stage56_sweep();
 if exists(select 1 from public.bot_updates where update_id=p_update) or exists(select 1 from public.bot_jobs where update_id=p_update) then return 'duplicate';end if;
 if exists(select 1 from public.bot_jobs where user_id=p_user and state in ('queued','running')) or exists(select 1 from public.ai_requests where user_id=p_user and status='running') then return 'busy';end if;
 if (select count(*) from public.bot_jobs where state in ('queued','running'))>=32 then return 'full';end if;
 insert into public.bot_updates(user_id,update_id) values(p_user,p_update) on conflict do nothing;
 if not found then return 'duplicate';end if;
 insert into public.bot_jobs(update_id,user_id,telegram_id,question,lang) values(p_update,p_user,p_telegram,trim(p_question),p_lang);
 return 'queued';
end$$;
create function public.stage56_claim() returns jsonb language plpgsql security invoker set search_path='' as $$
declare j public.bot_jobs%rowtype;
begin
 perform pg_advisory_xact_lock(hashtextextended('yuristim-bot-queue',56));
 perform public.stage56_sweep();
 if not exists(select 1 from public.bot_queue_config where singleton and enabled) then return null;end if;
 if (select count(*) from public.bot_jobs where state='running')>=2 then return null;end if;
 select * into j from public.bot_jobs where state='queued' and expires_at>now() order by created_at,id for update skip locked limit 1;
 if not found then return null;end if;
 update public.bot_jobs set state='running',started_at=now(),lease_until=now()+interval '4 minutes' where id=j.id returning * into j;
 return to_jsonb(j);
end$$;
create function public.stage56_finish(p_id uuid,p_state text,p_delivery text,p_code text) returns boolean language plpgsql security invoker set search_path='' as $$
begin
 if p_state not in ('completed','failed') or p_delivery not in ('sent','failed','unknown','skipped') then return false;end if;
 update public.bot_jobs set state=p_state,delivery=p_delivery,error_code=left(p_code,80),question=null,finished_at=now() where id=p_id and state='running' and lease_until>now();
 return found;
end$$;
revoke all on function public.stage56_sweep(),public.stage56_enqueue(uuid,bigint,bigint,text,text),public.stage56_claim(),public.stage56_finish(uuid,text,text,text) from public,anon,authenticated;
grant execute on function public.stage56_sweep(),public.stage56_enqueue(uuid,bigint,bigint,text,text),public.stage56_claim(),public.stage56_finish(uuid,text,text,text) to service_role;
select cron.schedule('yuristim-bot-sweep-v1','*/5 * * * *','select public.stage56_sweep()');
