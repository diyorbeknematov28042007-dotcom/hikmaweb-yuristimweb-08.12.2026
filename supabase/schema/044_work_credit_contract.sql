-- Work paid execution contract. No production worker or API is enabled.
alter table public.work_runs add column max_credits bigint not null default 0 check(max_credits between 0 and 100000000);
-- A future authenticated create endpoint must obtain explicit approval for this ceiling.
create function public.stage520_work_budget(p_user uuid,p_session uuid,p_run uuid,p_max bigint) returns boolean language plpgsql security invoker set search_path='' as $$
begin
 if p_max is null or p_max not between 1 and 100000000 then return false;end if;
 perform pg_advisory_xact_lock(hashtextextended(p_user::text,2));
 if public.stage5_session_deadline(p_user,p_session) is null then return false;end if;
 update public.work_runs set max_credits=p_max where id=p_run and user_id=p_user and session_id=p_session and state='queued' and not cancel_requested and expires_at>now() and max_credits=0;
 return found;
end$$;
create function public.stage520_work_begin(p_user uuid,p_run uuid,p_step uuid,p_lease uuid,p_model text,p_reserve bigint) returns uuid language plpgsql security invoker set search_path='' as $$
declare w public.work_runs%rowtype;s public.work_steps%rowtype; lot record;need bigint:=p_reserve;take bigint;alloc jsonb:='[]';thread uuid;used bigint;
begin
 if p_reserve is null or p_reserve not between 1 and 100000000 then raise exception 'invalid_request';end if;
 perform pg_advisory_xact_lock(hashtextextended(p_user::text,2));
 if not exists(select 1 from public.work_pipeline_config where singleton and enabled) or not exists(select 1 from public.ai_modes where mode='work' and provider='openai' and enabled and not free_preview and model=p_model) then raise exception 'provider_unconfigured';end if;
 select * into w from public.work_runs where id=p_run and user_id=p_user and state='running' and not cancel_requested and expires_at>now() for update;
 if not found or public.stage5_session_deadline(w.user_id,w.session_id) is null then raise exception 'cancelled';end if;
 select * into s from public.work_steps where id=p_step and run_id=p_run and state='running' and lease_token=p_lease and lease_until>now() for update;
 if not found then raise exception 'cancelled';end if;
 if exists(select 1 from public.ai_requests where id=p_step) or exists(select 1 from public.bot_jobs where id=p_step) or exists(select 1 from public.workspace_jobs where id=p_step) then raise exception 'duplicate_request';end if;
 if exists(select 1 from public.ai_requests where user_id=p_user and status in ('running','review')) or exists(select 1 from public.bot_jobs where user_id=p_user and state in ('queued','running')) or exists(select 1 from public.workspace_jobs where user_id=p_user and state in ('queued','running')) then raise exception 'request_in_progress';end if;
 select coalesce(sum(case when a.status in ('running','review') then a.reserved else coalesce(a.charged,0) end),0) into used from public.ai_requests a join public.work_steps z on z.id=a.id where z.run_id=p_run and a.user_id=p_user;
 if used+p_reserve>w.max_credits then raise exception 'budget_limit';end if;
 perform public.stage2_weekly(p_user);
 thread:=w.conversation_id;
 if thread is null then
  insert into public.ai_conversations(user_id,title) values(p_user,left(w.question,100)) returning id into thread;
  update public.work_runs set conversation_id=thread where id=w.id;
 elsif not exists(select 1 from public.ai_conversations where id=thread and user_id=p_user and deleted_at is null and archived_at is null) then raise exception 'thread_not_found';end if;
 for lot in select * from public.credit_lots where user_id=p_user and remaining>0 and starts_at<=now() and (expires_at is null or expires_at>now()) order by case kind when 'weekly' then 0 when 'subscription' then 1 else 2 end,expires_at nulls last,id for update loop
  take:=least(need,lot.remaining);update public.credit_lots set remaining=remaining-take where id=lot.id;
  alloc:=alloc||jsonb_build_array(jsonb_build_object('lot',lot.id,'amount',take));need:=need-take;exit when need=0;
 end loop;
 if need>0 then raise exception 'insufficient_credits';end if;
 insert into public.ai_requests(id,user_id,conversation_id,mode,platform,provider,model,reserved,allocations) values(p_step,p_user,thread,'work','web','openai',p_model,p_reserve,alloc);
 insert into public.credit_events(user_id,request_id,kind,amount) values(p_user,p_step,'reserve',-p_reserve);
 if s.ordinal=1 then insert into public.ai_messages(conversation_id,role,content,mode,request_id) values(thread,'user',w.question,'work',p_step);end if;
 return thread;
end$$;
-- Commit the credit settlement and the matching checkpoint in the SAME transaction.
create function public.stage520_work_settle(p_user uuid,p_run uuid,p_step uuid,p_lease uuid,p_status text,p_actual bigint,p_input bigint,p_output bigint,p_usd numeric,p_latency integer,p_text text,p_error text) returns jsonb language plpgsql security invoker set search_path='' as $$
declare w public.work_runs%rowtype;s public.work_steps%rowtype;a public.ai_requests%rowtype;terminal text;charge bigint;last_step boolean;
begin
 if p_status is null or p_status not in ('completed','failed','cancelled') or p_actual is null or p_actual<0 or (p_status='completed' and (p_text is null or char_length(trim(p_text)) not between 1 and 120000)) then raise exception 'invalid_settlement';end if;
 perform pg_advisory_xact_lock(hashtextextended(p_user::text,2));
 select * into w from public.work_runs where id=p_run and user_id=p_user and state='running' for update;
 if not found then raise exception 'settlement_pending';end if;
 select * into s from public.work_steps where id=p_step and run_id=p_run and state='running' and lease_token=p_lease and lease_until>now() for update;
 if not found then raise exception 'settlement_pending';end if;
 select * into a from public.ai_requests where id=p_step and user_id=p_user and mode='work' and conversation_id=w.conversation_id and status='running' for update;
 if not found then raise exception 'settlement_pending';end if;
 terminal:=case when w.cancel_requested or a.cancel_requested or public.stage5_session_deadline(w.user_id,w.session_id) is null or w.expires_at<=now() then 'cancelled' else p_status end;
 select not exists(select 1 from public.work_steps where run_id=p_run and ordinal>s.ordinal) into last_step;
 charge:=public.stage2_finish(p_user,p_step,terminal,p_actual,p_input,p_output,p_usd,p_latency,case when last_step and terminal='completed' then p_text else null end,p_error);
 if not public.stage517_work_finish(p_run,p_step,p_lease,terminal,case when terminal='completed' then p_text else null end,p_error) then raise exception 'settlement_pending';end if;
 return jsonb_build_object('status',terminal,'charged',charge,'conversation_id',w.conversation_id,'request_id',p_step,'run_id',p_run);
end$$;
-- Propagate owner cancellation to the existing AI watcher, if a step has reserved credits.
create or replace function public.stage517_work_cancel(p_user uuid,p_run uuid) returns boolean language plpgsql security invoker set search_path='' as $$
declare w public.work_runs%rowtype;
begin
 perform pg_advisory_xact_lock(hashtextextended(p_user::text,2));
 select * into w from public.work_runs where id=p_run and user_id=p_user and state in ('queued','running') for update;
 if not found then return false;end if;
 update public.work_runs set cancel_requested=true where id=w.id;
 update public.ai_requests set cancel_requested=true where user_id=p_user and status='running' and id in (select id from public.work_steps where run_id=w.id and state='running');
 if not exists(select 1 from public.work_steps where run_id=w.id and state='running') then
  update public.work_steps set state='cancelled',finished_at=now(),error_code='cancelled' where run_id=w.id and state='queued';
  update public.work_runs set state='cancelled',question=null,finished_at=now(),error_code='cancelled' where id=w.id;
 end if;
 return true;
end$$;
revoke all on function public.stage520_work_budget(uuid,uuid,uuid,bigint),public.stage520_work_begin(uuid,uuid,uuid,uuid,text,bigint),public.stage520_work_settle(uuid,uuid,uuid,uuid,text,bigint,bigint,bigint,numeric,integer,text,text) from public,anon,authenticated;
grant execute on function public.stage520_work_budget(uuid,uuid,uuid,bigint),public.stage520_work_begin(uuid,uuid,uuid,uuid,text,bigint),public.stage520_work_settle(uuid,uuid,uuid,uuid,text,bigint,bigint,bigint,numeric,integer,text,text) to service_role;
