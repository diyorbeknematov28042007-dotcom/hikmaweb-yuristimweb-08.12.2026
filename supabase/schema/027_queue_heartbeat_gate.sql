-- Gate new work on a recently observed consumer poll.
create or replace function public.stage56_enqueue(p_user uuid,p_telegram bigint,p_update bigint,p_question text,p_lang text) returns text language plpgsql security invoker set search_path='' as $$
begin
 perform pg_advisory_xact_lock(hashtextextended('yuristim-bot-queue',56));
 if not exists(select 1 from public.bot_queue_config where singleton and enabled) then return 'disabled';end if;
 if p_update is null or p_update<0 or p_question is null or char_length(trim(p_question)) not between 1 and 12000 or p_lang is null or p_lang not in ('uz','ru','en') or not exists(select 1 from public.profiles where id=p_user and telegram_id=p_telegram and onboarding_completed) then return 'invalid';end if;
 perform public.stage56_sweep();
 if exists(select 1 from public.bot_updates where update_id=p_update) or exists(select 1 from public.bot_jobs where update_id=p_update) then return 'duplicate';end if;
 if not exists(select 1 from public.bot_queue_config where singleton and last_poll_at>now()-interval '3 minutes') then return 'unavailable';end if;
 if exists(select 1 from public.bot_jobs where user_id=p_user and state in ('queued','running')) or exists(select 1 from public.ai_requests where user_id=p_user and status='running') then return 'busy';end if;
 if (select count(*) from public.bot_jobs where state in ('queued','running'))>=32 then return 'full';end if;
 insert into public.bot_updates(user_id,update_id) values(p_user,p_update) on conflict do nothing;
 if not found then return 'duplicate';end if;
 insert into public.bot_jobs(update_id,user_id,telegram_id,question,lang) values(p_update,p_user,p_telegram,trim(p_question),p_lang);
 return 'queued';
end$$;
revoke all on function public.stage56_enqueue(uuid,bigint,bigint,text,text) from public,anon,authenticated;
grant execute on function public.stage56_enqueue(uuid,bigint,bigint,text,text) to service_role;