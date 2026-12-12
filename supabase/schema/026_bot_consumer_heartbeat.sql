alter table public.bot_queue_config add column last_poll_at timestamptz;
create or replace function public.stage56_claim() returns jsonb language plpgsql security invoker set search_path='' as $$
declare j public.bot_jobs%rowtype;
begin
 perform pg_advisory_xact_lock(hashtextextended('yuristim-bot-queue',56));
 update public.bot_queue_config set last_poll_at=clock_timestamp() where singleton;
 perform public.stage56_sweep();
 if not exists(select 1 from public.bot_queue_config where singleton and enabled) then return null;end if;
 if (select count(*) from public.bot_jobs where state='running')>=2 then return null;end if;
 select * into j from public.bot_jobs where state='queued' and expires_at>now() order by created_at,id for update skip locked limit 1;
 if not found then return null;end if;
 update public.bot_jobs set state='running',started_at=now(),lease_until=now()+interval '4 minutes' where id=j.id returning * into j;
 return to_jsonb(j);
end$$;
revoke all on function public.stage56_claim() from public,anon,authenticated;
grant execute on function public.stage56_claim() to service_role;