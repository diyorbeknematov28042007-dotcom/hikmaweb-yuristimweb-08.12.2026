-- Stage 05.16: disabled persistent step ledger. No provider, payment, or automatic worker is enabled.
create table public.work_pipeline_config(singleton boolean primary key default true check(singleton),enabled boolean not null default false);
insert into public.work_pipeline_config values(true,false);
create table public.work_runs(
 id uuid primary key,user_id uuid not null references public.profiles(id) on delete cascade,session_id uuid not null,
 conversation_id uuid references public.ai_conversations(id) on delete cascade,
 lang text not null check(lang in ('uz','ru','en')),
 question text check(char_length(question)<=100000),
 state text not null default 'queued' check(state in ('queued','running','completed','failed','cancelled','interrupted')),
 cancel_requested boolean not null default false,
 created_at timestamptz not null default now(),expires_at timestamptz not null default now()+interval '2 hours',
 finished_at timestamptz,error_code text
);
create unique index work_runs_one_active on public.work_runs(user_id) where state in ('queued','running');
create index work_runs_pending on public.work_runs(created_at,id) where state in ('queued','running');
create table public.work_steps(
 id uuid primary key default gen_random_uuid(),run_id uuid not null references public.work_runs(id) on delete cascade,
 ordinal integer not null check(ordinal between 1 and 8),
 kind text not null check(kind in ('outline','research','draft','review','finalize')),
 state text not null default 'queued' check(state in ('queued','running','completed','failed','cancelled','interrupted')),
 lease_token uuid,lease_until timestamptz,started_at timestamptz,finished_at timestamptz,
 checkpoint text check(char_length(checkpoint)<=120000),error_code text,
 unique(run_id,ordinal)
);
create unique index work_steps_one_running on public.work_steps(run_id) where state='running';
alter table public.work_pipeline_config enable row level security;
alter table public.work_runs enable row level security;
alter table public.work_steps enable row level security;
revoke all on public.work_pipeline_config,public.work_runs,public.work_steps from public,anon,authenticated;
grant select,update on public.work_pipeline_config to service_role;
grant select,insert,update,delete on public.work_runs,public.work_steps to service_role;

create function public.stage517_work_create(p_user uuid,p_session uuid,p_id uuid,p_thread uuid,p_lang text,p_question text,p_steps text[]) returns text language plpgsql security invoker set search_path='' as $$
begin
 perform pg_advisory_xact_lock(hashtextextended(p_user::text,2));
 if not exists(select 1 from public.work_pipeline_config where singleton and enabled) or not exists(select 1 from public.ai_modes where mode='work' and enabled and not free_preview) then return 'disabled';end if;
 if public.stage5_session_deadline(p_user,p_session) is null or not exists(select 1 from public.profiles where id=p_user and onboarding_completed) then return 'unauthorized';end if;
 if p_id is null or p_lang is null or p_lang not in ('uz','ru','en') or p_question is null or char_length(trim(p_question)) not between 1 and 100000 or coalesce(cardinality(p_steps),0) not between 1 and 8 or array_ndims(p_steps)<>1 or exists(select 1 from unnest(p_steps) k where k is null or k not in ('outline','research','draft','review','finalize')) then return 'invalid';end if;
 if p_thread is not null and not exists(select 1 from public.ai_conversations where id=p_thread and user_id=p_user and deleted_at is null and archived_at is null) then return 'invalid';end if;
 if exists(select 1 from public.work_runs where id=p_id and user_id=p_user and session_id=p_session and conversation_id is not distinct from p_thread and lang=p_lang and question=trim(p_question) and (select array_agg(kind order by ordinal) from public.work_steps where run_id=p_id)=p_steps) then return 'duplicate';end if;
 if exists(select 1 from public.work_runs where id=p_id) then return 'invalid';end if;
 if exists(select 1 from public.work_runs where user_id=p_user and state in ('queued','running')) or exists(select 1 from public.ai_requests where user_id=p_user and status='running') or exists(select 1 from public.bot_jobs where user_id=p_user and state in ('queued','running')) or exists(select 1 from public.workspace_jobs where user_id=p_user and state in ('queued','running')) then return 'busy';end if;
 insert into public.work_runs(id,user_id,session_id,conversation_id,lang,question) values(p_id,p_user,p_session,p_thread,p_lang,trim(p_question));
 insert into public.work_steps(run_id,ordinal,kind) select p_id,o,k from unnest(p_steps) with ordinality as x(k,o);
 return 'queued';
end$$;

-- Only a trusted future executor may claim; each step is claimed at most once.
create function public.stage517_work_claim() returns jsonb language plpgsql security invoker set search_path='' as $$
declare w public.work_runs%rowtype;s public.work_steps%rowtype;
begin
 if not exists(select 1 from public.work_pipeline_config where singleton and enabled) or not exists(select 1 from public.ai_modes where mode='work' and enabled and not free_preview) then return null;end if;
 select * into w from public.work_runs r where r.state in ('queued','running') and not r.cancel_requested and r.expires_at>now()
 and public.stage5_session_deadline(r.user_id,r.session_id) is not null
 and exists(select 1 from public.work_steps z where z.run_id=r.id and z.state='queued')
 and not exists(select 1 from public.work_steps z where z.run_id=r.id and z.state='running')
 order by r.created_at,r.id for update skip locked limit 1;
 if not found then return null;end if;
 select * into s from public.work_steps where run_id=w.id and state='queued' order by ordinal limit 1 for update;
 if not found or exists(select 1 from public.work_steps z where z.run_id=w.id and z.ordinal<s.ordinal and z.state<>'completed') then return null;end if;
 update public.work_steps set state='running',lease_token=gen_random_uuid(),lease_until=now()+interval '4 minutes',started_at=now() where id=s.id returning * into s;
 update public.work_runs set state='running' where id=w.id;
 return jsonb_build_object('run_id',w.id,'user_id',w.user_id,'session_id',w.session_id,'conversation_id',w.conversation_id,'lang',w.lang,'question',w.question,'step_id',s.id,'ordinal',s.ordinal,'kind',s.kind,'lease_token',s.lease_token,'lease_until',s.lease_until,'previous',coalesce((select jsonb_agg(jsonb_build_object('ordinal',ordinal,'kind',kind,'checkpoint',checkpoint) order by ordinal) from public.work_steps where run_id=w.id and state='completed'),'[]'::jsonb));
end$$;

create function public.stage517_work_finish(p_run uuid,p_step uuid,p_lease uuid,p_status text,p_checkpoint text,p_error text default null) returns boolean language plpgsql security invoker set search_path='' as $$
declare w public.work_runs%rowtype;s public.work_steps%rowtype;terminal text;
begin
 if p_status is null or p_status not in ('completed','failed','cancelled') or (p_status='completed' and (p_checkpoint is null or char_length(trim(p_checkpoint)) not between 1 and 120000)) or coalesce(char_length(p_checkpoint),0)>120000 then return false;end if;
 select * into w from public.work_runs where id=p_run and state='running' for update;
 if not found then return false;end if;
 select * into s from public.work_steps where id=p_step and run_id=p_run and state='running' and lease_token=p_lease and lease_until>now() for update;
 if not found then return false;end if;
 terminal:=case when w.cancel_requested or public.stage5_session_deadline(w.user_id,w.session_id) is null or w.expires_at<=now() then 'cancelled' else p_status end;
 update public.work_steps set state=terminal,checkpoint=case when terminal='completed' then p_checkpoint else null end,finished_at=now(),error_code=case when terminal='completed' then null when terminal='cancelled' then 'cancelled' else 'step_failed' end,lease_token=null,lease_until=null where id=s.id;
 if terminal='completed' and exists(select 1 from public.work_steps where run_id=w.id and state='queued') then return true;end if;
 update public.work_steps set state='cancelled',finished_at=now(),error_code='run_ended' where run_id=w.id and state='queued';
 update public.work_runs set state=terminal,question=null,finished_at=now(),error_code=case when terminal='completed' then null when terminal='cancelled' then 'cancelled' else 'step_failed' end where id=w.id;
 return true;
end$$;

create function public.stage517_work_cancel(p_user uuid,p_run uuid) returns boolean language plpgsql security invoker set search_path='' as $$
declare w public.work_runs%rowtype;
begin
 select * into w from public.work_runs where id=p_run and user_id=p_user and state in ('queued','running') for update;
 if not found then return false;end if;
 update public.work_runs set cancel_requested=true where id=w.id;
 if not exists(select 1 from public.work_steps where run_id=w.id and state='running') then
  update public.work_steps set state='cancelled',finished_at=now(),error_code='cancelled' where run_id=w.id and state='queued';
  update public.work_runs set state='cancelled',question=null,finished_at=now(),error_code='cancelled' where id=w.id;
 end if;
 return true;
end$$;

create function public.stage517_work_sweep() returns integer language plpgsql security invoker set search_path='' as $$
declare w public.work_runs%rowtype;n integer:=0;has_running boolean;target text;
begin
 for w in select r.* from public.work_runs r where r.state in ('queued','running')
 and (r.expires_at<=now() or public.stage5_session_deadline(r.user_id,r.session_id) is null or exists(select 1 from public.work_steps z where z.run_id=r.id and z.state='running' and z.lease_until<=now()) or (r.cancel_requested and not exists(select 1 from public.work_steps z where z.run_id=r.id and z.state='running')))
 order by r.created_at,r.id for update skip locked limit 32 loop
  select exists(select 1 from public.work_steps where run_id=w.id and state='running') into has_running;
  target:=case when has_running then 'interrupted' else 'cancelled' end;
  update public.work_steps set state=case when state='running' then 'interrupted' else 'cancelled' end,lease_token=null,lease_until=null,finished_at=now(),error_code=case when state='running' then 'execution_unknown' else 'run_ended' end where run_id=w.id and state in ('queued','running');
  update public.work_runs set state=target,question=null,finished_at=now(),error_code=case when target='interrupted' then 'execution_unknown' else 'cancelled' end where id=w.id;
  n:=n+1;
 end loop;
 return n;
end$$;

create function public.stage517_work_status(p_user uuid,p_run uuid) returns jsonb language sql security invoker set search_path='' as $$
 select jsonb_build_object('id',r.id,'state',r.state,'cancel_requested',r.cancel_requested,'created_at',r.created_at,'finished_at',r.finished_at,'error_code',r.error_code,'steps',coalesce((select jsonb_agg(jsonb_build_object('ordinal',s.ordinal,'kind',s.kind,'state',s.state,'started_at',s.started_at,'finished_at',s.finished_at,'error_code',s.error_code) order by s.ordinal) from public.work_steps s where s.run_id=r.id),'[]'::jsonb))
 from public.work_runs r where r.id=p_run and r.user_id=p_user
$$;
revoke all on function public.stage517_work_create(uuid,uuid,uuid,uuid,text,text,text[]),public.stage517_work_claim(),public.stage517_work_finish(uuid,uuid,uuid,text,text,text),public.stage517_work_cancel(uuid,uuid),public.stage517_work_sweep(),public.stage517_work_status(uuid,uuid) from public,anon,authenticated;
grant execute on function public.stage517_work_create(uuid,uuid,uuid,uuid,text,text,text[]),public.stage517_work_claim(),public.stage517_work_finish(uuid,uuid,uuid,text,text,text),public.stage517_work_cancel(uuid,uuid),public.stage517_work_sweep(),public.stage517_work_status(uuid,uuid) to service_role;
