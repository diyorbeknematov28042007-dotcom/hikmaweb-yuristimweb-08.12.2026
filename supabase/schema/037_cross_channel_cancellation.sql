alter table public.workspace_jobs add column cancel_requested boolean not null default false;
alter table public.bot_jobs add column cancel_requested boolean not null default false;
CREATE FUNCTION public.stage515_begin(p_user uuid, p_request uuid, p_thread uuid, p_mode text, p_platform text, p_provider text, p_model text, p_reserve bigint, p_text text, p_regenerate boolean, p_durable boolean)
 RETURNS uuid
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare lot record; remaining_need bigint:=p_reserve; take bigint; alloc jsonb:='[]'; thread uuid:=p_thread; last_role text; last_content text;
begin
 if p_reserve is null or p_reserve<0 or p_reserve>100000000 or p_text is null or char_length(p_text)>(case when p_mode='work' then 100000 else 12000 end) or char_length(trim(p_text))=0 or (p_platform='bot' and p_mode<>'chat') then raise exception 'invalid_request'; end if;
 if p_reserve=0 and not exists(select 1 from public.ai_modes where mode=p_mode and provider=p_provider and model=p_model and enabled and free_preview) then raise exception 'invalid_request'; end if;
 perform pg_advisory_xact_lock(hashtextextended(p_user::text,2));
 -- All channel admissions share the existing per-user lock.
 if p_durable is true then
  if p_platform='bot' then
   if not exists(select 1 from public.bot_jobs where id=p_request and user_id=p_user and state='running' and lease_until>now() and not cancel_requested) then raise exception 'cancelled';end if;
  else
   if not exists(select 1 from public.workspace_jobs where id=p_request and user_id=p_user and platform=p_platform and mode=p_mode and state='running' and lease_until>now() and not cancel_requested and public.stage5_session_deadline(user_id,session_id) is not null) then raise exception 'cancelled';end if;
  end if;
 elsif exists(select 1 from public.workspace_jobs where id=p_request) or exists(select 1 from public.bot_jobs where id=p_request) then raise exception 'duplicate_request';
 end if;
 if exists(select 1 from public.bot_jobs where user_id=p_user and state in ('queued','running') and id<>p_request) or exists(select 1 from public.workspace_jobs where user_id=p_user and state in ('queued','running') and id<>p_request) then raise exception 'request_in_progress';end if;
 perform public.stage2_weekly(p_user);
 if exists(select 1 from public.ai_requests where id=p_request) then raise exception 'duplicate_request'; end if;
 if exists(select 1 from public.ai_requests where user_id=p_user and status='running') then raise exception 'request_in_progress'; end if;
 if thread is null then
  if p_regenerate then raise exception 'invalid_request'; end if;
  insert into public.ai_conversations(user_id,title) values(p_user,left(p_text,100)) returning id into thread;
 elsif not exists(select 1 from public.ai_conversations where id=thread and user_id=p_user and deleted_at is null and archived_at is null) then raise exception 'thread_not_found'; end if;
 if p_regenerate then
  select content into last_content from public.ai_messages where conversation_id=thread and role='user' order by id desc limit 1;
  if last_content is distinct from p_text then raise exception 'invalid_regeneration'; end if;
 end if;
 if p_reserve>0 then
 for lot in select * from public.credit_lots where user_id=p_user and remaining>0 and starts_at<=now() and (expires_at is null or expires_at>now()) order by case kind when 'weekly' then 0 when 'subscription' then 1 else 2 end,expires_at nulls last,id for update loop
  take:=least(remaining_need,lot.remaining);
  update public.credit_lots set remaining=remaining-take where id=lot.id;
  alloc:=alloc||jsonb_build_array(jsonb_build_object('lot',lot.id,'amount',take));
  remaining_need:=remaining_need-take;
  exit when remaining_need=0;
 end loop;
 end if;
 if remaining_need>0 then raise exception 'insufficient_credits'; end if;
 insert into public.ai_requests(id,user_id,conversation_id,mode,platform,provider,model,reserved,allocations) values(p_request,p_user,thread,p_mode,p_platform,p_provider,p_model,p_reserve,alloc);
 if p_reserve>0 then insert into public.credit_events(user_id,request_id,kind,amount) values(p_user,p_request,'reserve',-p_reserve); end if;
 if not p_regenerate then insert into public.ai_messages(conversation_id,role,content,mode,request_id) values(thread,'user',p_text,p_mode,p_request); end if;
 update public.ai_conversations set updated_at=now() where id=thread;
 return thread;
end$function$;

create or replace function public.stage2_begin(p_user uuid,p_request uuid,p_thread uuid,p_mode text,p_platform text,p_provider text,p_model text,p_reserve bigint,p_text text,p_regenerate boolean default false) returns uuid language sql set search_path='' as $$select public.stage515_begin(p_user,p_request,p_thread,p_mode,p_platform,p_provider,p_model,p_reserve,p_text,p_regenerate,false)$$;
create or replace function public.stage512_enqueue(p_user uuid,p_session uuid,p_id uuid,p_thread uuid,p_mode text,p_platform text,p_lang text,p_question text,p_general boolean,p_canary boolean) returns text language plpgsql security invoker set search_path='' as $$
begin
 perform pg_advisory_xact_lock(hashtextextended('yuristim-workspace-queue',511));
 if not exists(select 1 from public.workspace_queue_config where singleton and (enabled or (canary_enabled and p_canary is true))) then return 'disabled';end if;
 if p_id is null or p_mode is null or p_mode not in ('chat','work') or p_platform is null or p_platform not in ('web','mini') or p_lang is null or p_lang not in ('uz','ru','en') or p_question is null or char_length(trim(p_question)) not between 1 and (case when p_mode='chat' then 12000 else 100000 end) then return 'invalid';end if;
 if public.stage5_session_deadline(p_user,p_session) is null or not exists(select 1 from public.profiles where id=p_user and onboarding_completed) then return 'unauthorized';end if;
 if not exists(select 1 from public.ai_modes where mode=p_mode and enabled and (not free_preview or p_general is true)) then return 'mode_unavailable';end if;
 if p_thread is not null and not exists(select 1 from public.ai_conversations where id=p_thread and user_id=p_user and deleted_at is null and archived_at is null) then return 'invalid';end if;
 perform pg_advisory_xact_lock(hashtextextended(p_user::text,2));
 perform public.stage511_sweep();
 if exists(select 1 from public.workspace_jobs where id=p_id and user_id=p_user) then return 'duplicate';end if;
 if exists(select 1 from public.workspace_jobs where id=p_id) or exists(select 1 from public.ai_requests where id=p_id) or exists(select 1 from public.bot_jobs where id=p_id) then return 'invalid';end if;
 if not exists(select 1 from public.workspace_queue_config where singleton and last_poll_at>now()-interval '3 minutes') then return 'unavailable';end if;
 if exists(select 1 from public.workspace_jobs where user_id=p_user and state in ('queued','running')) or exists(select 1 from public.ai_requests where user_id=p_user and status='running') or exists(select 1 from public.bot_jobs where user_id=p_user and state in ('queued','running')) then return 'busy';end if;
 if (select count(*) from public.workspace_jobs where state in ('queued','running'))>=16 then return 'full';end if;
 insert into public.workspace_jobs(id,user_id,session_id,conversation_id,mode,platform,lang,question,general_question,is_canary) values(p_id,p_user,p_session,p_thread,p_mode,p_platform,p_lang,trim(p_question),p_general is true,p_canary is true);
 return 'queued';
end$$;

create or replace function public.stage59_enqueue(p_user uuid,p_telegram bigint,p_update bigint,p_question text,p_lang text,p_canary boolean) returns text language plpgsql security invoker set search_path='' as $$
begin
 perform pg_advisory_xact_lock(hashtextextended('yuristim-bot-queue',56));
 if not exists(select 1 from public.bot_queue_config where singleton and (enabled or (p_canary is true and canary_enabled))) then return 'disabled';end if;
 if p_update is null or p_update<0 or p_question is null or char_length(trim(p_question)) not between 1 and 12000 or p_lang is null or p_lang not in ('uz','ru','en') or not exists(select 1 from public.profiles where id=p_user and telegram_id=p_telegram and onboarding_completed) then return 'invalid';end if;
 perform pg_advisory_xact_lock(hashtextextended(p_user::text,2));
 perform public.stage56_sweep();
 if exists(select 1 from public.bot_updates where update_id=p_update) or exists(select 1 from public.bot_jobs where update_id=p_update) then return 'duplicate';end if;
 if not exists(select 1 from public.bot_queue_config where singleton and last_poll_at>now()-interval '3 minutes') then return 'unavailable';end if;
 if exists(select 1 from public.bot_jobs where user_id=p_user and state in ('queued','running')) or exists(select 1 from public.ai_requests where user_id=p_user and status='running') or exists(select 1 from public.workspace_jobs where user_id=p_user and state in ('queued','running')) then return 'busy';end if;
 if (select count(*) from public.bot_jobs where state in ('queued','running'))>=32 then return 'full';end if;
 insert into public.bot_updates(user_id,update_id) values(p_user,p_update) on conflict do nothing;
 if not found then return 'duplicate';end if;
 insert into public.bot_jobs(update_id,user_id,telegram_id,question,lang,is_canary) values(p_update,p_user,p_telegram,trim(p_question),p_lang,p_canary is true);
 return 'queued';
end$$;

create or replace function public.stage511_cancel(p_user uuid,p_id uuid) returns boolean language plpgsql security invoker set search_path='' as $$
begin
 perform pg_advisory_xact_lock(hashtextextended(p_user::text,2));
 update public.workspace_jobs set state='cancelled',cancel_requested=true,question=null,finished_at=now(),error_code='cancelled' where id=p_id and user_id=p_user and state='queued';
 if found then return true;end if;
 update public.workspace_jobs j set cancel_requested=true where j.id=p_id and j.user_id=p_user and j.state='running' and not exists(select 1 from public.ai_requests r where r.id=j.id and r.status<>'running');
 if not found then return false;end if;
 perform public.stage2_cancel(p_user,p_id);
 return true;
end$$;
create function public.stage515_bot_cancel(p_user uuid) returns jsonb language plpgsql security invoker set search_path='' as $$
declare j public.bot_jobs%rowtype;
begin
 perform pg_advisory_xact_lock(hashtextextended(p_user::text,2));
 select * into j from public.bot_jobs where user_id=p_user and state in ('queued','running') order by created_at desc limit 1 for update;
 if not found then return jsonb_build_object('cancelled',false);end if;
 if j.state='queued' then
  update public.bot_jobs set state='failed',cancel_requested=true,question=null,finished_at=now(),delivery='skipped',error_code='cancelled' where id=j.id;
 elsif exists(select 1 from public.ai_requests where id=j.id and status<>'running') then return jsonb_build_object('cancelled',false);
 else
  update public.bot_jobs set cancel_requested=true where id=j.id;
  perform public.stage2_cancel(p_user,j.id);
 end if;
 return jsonb_build_object('cancelled',true,'request_id',j.id);
end$$;
revoke all on function public.stage515_begin(uuid,uuid,uuid,text,text,text,text,bigint,text,boolean,boolean),public.stage515_bot_cancel(uuid) from public,anon,authenticated;
grant execute on function public.stage515_begin(uuid,uuid,uuid,text,text,text,text,bigint,text,boolean,boolean),public.stage515_bot_cancel(uuid) to service_role;
