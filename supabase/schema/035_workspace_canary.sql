alter table public.workspace_queue_config add column canary_enabled boolean not null default false;
alter table public.workspace_jobs add column is_canary boolean not null default false;
create function public.stage512_enqueue(p_user uuid,p_session uuid,p_id uuid,p_thread uuid,p_mode text,p_platform text,p_lang text,p_question text,p_general boolean,p_canary boolean) returns text language plpgsql security invoker set search_path='' as $$
begin
 perform pg_advisory_xact_lock(hashtextextended('yuristim-workspace-queue',511));
 if not exists(select 1 from public.workspace_queue_config where singleton and (enabled or (canary_enabled and p_canary is true))) then return 'disabled';end if;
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
 insert into public.workspace_jobs(id,user_id,session_id,conversation_id,mode,platform,lang,question,general_question,is_canary) values(p_id,p_user,p_session,p_thread,p_mode,p_platform,p_lang,trim(p_question),p_general is true,p_canary is true);
 return 'queued';
end$$;
create or replace function public.stage511_claim() returns jsonb language plpgsql security invoker set search_path='' as $$
declare j public.workspace_jobs%rowtype;
begin
 perform pg_advisory_xact_lock(hashtextextended('yuristim-workspace-queue',511));
 update public.workspace_queue_config set last_poll_at=clock_timestamp() where singleton;
 perform public.stage511_sweep();
 if not exists(select 1 from public.workspace_queue_config where singleton and (enabled or canary_enabled)) then return null;end if;
 update public.workspace_jobs set state='cancelled',question=null,finished_at=now(),error_code='session_expired' where state='queued' and public.stage5_session_deadline(user_id,session_id) is null;
 if exists(select 1 from public.workspace_jobs where state='running') then return null;end if;
 select * into j from public.workspace_jobs where state='queued' and expires_at>now() and exists(select 1 from public.workspace_queue_config c where c.singleton and (c.enabled or (c.canary_enabled and workspace_jobs.is_canary))) order by created_at,id for update skip locked limit 1;
 if not found then return null;end if;
 update public.workspace_jobs set state='running',started_at=now(),lease_until=now()+interval '4 minutes' where id=j.id returning * into j;
 return to_jsonb(j);
end$$;

revoke all on function public.stage512_enqueue(uuid,uuid,uuid,uuid,text,text,text,text,boolean,boolean) from public,anon,authenticated;
grant execute on function public.stage512_enqueue(uuid,uuid,uuid,uuid,text,text,text,text,boolean,boolean) to service_role;