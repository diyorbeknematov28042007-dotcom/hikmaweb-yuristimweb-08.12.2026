-- Durable workspace job groundwork. Disabled by default; no paid Work activation.
create table public.workspace_queue_config(singleton boolean primary key default true check(singleton),enabled boolean not null default false,last_poll_at timestamptz);
insert into public.workspace_queue_config(singleton) values(true);
create table public.workspace_jobs(
 id uuid primary key,user_id uuid not null references public.profiles(id) on delete cascade,
 conversation_id uuid references public.ai_conversations(id) on delete cascade,
 session_id uuid not null,
 mode text not null check(mode in ('chat','work')),
 platform text not null check(platform in ('web','mini')),
 lang text not null check(lang in ('uz','ru','en')),
 question text check(char_length(question)<=100000),
 general_question boolean not null default false,
 state text not null default 'queued' check(state in ('queued','running','completed','failed','cancelled','expired','interrupted')),
 created_at timestamptz not null default now(),expires_at timestamptz not null default now()+interval '10 minutes',
 started_at timestamptz,lease_until timestamptz,finished_at timestamptz,error_code text
);
create index workspace_jobs_owner on public.workspace_jobs(user_id,created_at desc);
create index workspace_jobs_conversation on public.workspace_jobs(conversation_id);
create index workspace_jobs_pending on public.workspace_jobs(created_at,id) where state='queued';
create unique index workspace_jobs_one_pending on public.workspace_jobs(user_id) where state in ('queued','running');
alter table public.workspace_jobs enable row level security;
alter table public.workspace_queue_config enable row level security;
revoke all on public.workspace_jobs,public.workspace_queue_config from public,anon,authenticated;
grant select,insert,update,delete on public.workspace_jobs to service_role;
grant select,update on public.workspace_queue_config to service_role;
create function public.stage511_sweep() returns integer language plpgsql security invoker set search_path='' as $$
declare a integer;b integer;
begin
 update public.workspace_jobs set state='expired',question=null,finished_at=now(),error_code='queue_expired' where state='queued' and expires_at<=now();
 get diagnostics a=row_count;
 update public.workspace_jobs j set state=case when r.status='completed' then 'completed' when r.status='cancelled' then 'cancelled' when r.status='failed' then 'failed' else 'interrupted' end,
 conversation_id=coalesce(r.conversation_id,j.conversation_id),question=null,finished_at=now(),
 error_code=case when r.status in ('completed','cancelled') then null else 'execution_unknown' end
 from public.ai_requests r where j.id=r.id and j.user_id=r.user_id and j.state='running' and j.lease_until<=now();
 get diagnostics b=row_count;
 update public.workspace_jobs set state='interrupted',question=null,finished_at=now(),error_code='execution_unknown' where state='running' and lease_until<=now();
 return a+b;
end$$;
create function public.stage511_enqueue(p_user uuid,p_session uuid,p_id uuid,p_thread uuid,p_mode text,p_platform text,p_lang text,p_question text,p_general boolean) returns text language plpgsql security invoker set search_path='' as $$
begin
 perform pg_advisory_xact_lock(hashtextextended('yuristim-workspace-queue',511));
 if not exists(select 1 from public.workspace_queue_config where singleton and enabled) then return 'disabled';end if;
 if p_id is null or p_mode is null or p_mode not in ('chat','work') or p_platform is null or p_platform not in ('web','mini') or p_lang is null or p_lang not in ('uz','ru','en') or p_question is null or char_length(trim(p_question)) not between 1 and (case when p_mode='chat' then 12000 else 100000 end) then return 'invalid';end if;
 if public.stage5_session_deadline(p_user,p_session) is null or not exists(select 1 from public.profiles where id=p_user and onboarding_completed) then return 'unauthorized';end if;
 if not exists(select 1 from public.ai_modes where mode=p_mode and enabled and (not free_preview or p_general is true)) then return 'mode_unavailable';end if;
 if p_thread is not null and not exists(select 1 from public.ai_conversations where id=p_thread and user_id=p_user and deleted_at is null and archived_at is null) then return 'invalid';end if;
 perform public.stage511_sweep();
 if exists(select 1 from public.workspace_jobs where id=p_id and user_id=p_user) then return 'duplicate';end if;
 if exists(select 1 from public.workspace_jobs where id=p_id) or exists(select 1 from public.ai_requests where id=p_id) or exists(select 1 from public.bot_jobs where id=p_id) then return 'invalid';end if;
 if not exists(select 1 from public.workspace_queue_config where singleton and last_poll_at>now()-interval '3 minutes') then return 'unavailable';end if;
 if exists(select 1 from public.workspace_jobs where user_id=p_user and state in ('queued','running')) or exists(select 1 from public.ai_requests where user_id=p_user and status='running') or exists(select 1 from public.bot_jobs where user_id=p_user and state in ('queued','running')) then return 'busy';end if;
 if (select count(*) from public.workspace_jobs where state in ('queued','running'))>=16 then return 'full';end if;
 insert into public.workspace_jobs(id,user_id,session_id,conversation_id,mode,platform,lang,question,general_question) values(p_id,p_user,p_session,p_thread,p_mode,p_platform,p_lang,trim(p_question),p_general is true);
 return 'queued';
end$$;
create function public.stage511_claim() returns jsonb language plpgsql security invoker set search_path='' as $$
declare j public.workspace_jobs%rowtype;
begin
 perform pg_advisory_xact_lock(hashtextextended('yuristim-workspace-queue',511));
 update public.workspace_queue_config set last_poll_at=clock_timestamp() where singleton;
 perform public.stage511_sweep();
 if not exists(select 1 from public.workspace_queue_config where singleton and enabled) then return null;end if;
 update public.workspace_jobs set state='cancelled',question=null,finished_at=now(),error_code='session_expired' where state='queued' and public.stage5_session_deadline(user_id,session_id) is null;
 if exists(select 1 from public.workspace_jobs where state='running') then return null;end if;
 select * into j from public.workspace_jobs where state='queued' and expires_at>now() order by created_at,id for update skip locked limit 1;
 if not found then return null;end if;
 update public.workspace_jobs set state='running',started_at=now(),lease_until=now()+interval '4 minutes' where id=j.id returning * into j;
 return to_jsonb(j);
end$$;
create function public.stage511_finish(p_id uuid,p_state text,p_thread uuid,p_code text) returns boolean language plpgsql security invoker set search_path='' as $$
begin
 if p_state not in ('completed','failed','cancelled') then return false;end if;
 update public.workspace_jobs j set state=p_state,conversation_id=coalesce(p_thread,j.conversation_id),question=null,finished_at=now(),error_code=left(p_code,80)
 where j.id=p_id and j.state='running' and j.lease_until>now()
 and (p_thread is null or exists(select 1 from public.ai_conversations c where c.id=p_thread and c.user_id=j.user_id));
 return found;
end$$;
create function public.stage511_cancel(p_user uuid,p_id uuid) returns boolean language plpgsql security invoker set search_path='' as $$
begin
 perform pg_advisory_xact_lock(hashtextextended('yuristim-workspace-queue',511));
 update public.workspace_jobs set state='cancelled',question=null,finished_at=now(),error_code='cancelled' where id=p_id and user_id=p_user and state='queued';
 if found then return true;end if;
 return false;
end$$;
revoke all on function public.stage511_sweep(),public.stage511_enqueue(uuid,uuid,uuid,uuid,text,text,text,text,boolean),public.stage511_claim(),public.stage511_finish(uuid,text,uuid,text),public.stage511_cancel(uuid,uuid) from public,anon,authenticated;
grant execute on function public.stage511_sweep(),public.stage511_enqueue(uuid,uuid,uuid,uuid,text,text,text,text,boolean),public.stage511_claim(),public.stage511_finish(uuid,text,uuid,text),public.stage511_cancel(uuid,uuid) to service_role;
select cron.schedule('yuristim-workspace-sweep-v1','*/5 * * * *','select public.stage511_sweep()');
