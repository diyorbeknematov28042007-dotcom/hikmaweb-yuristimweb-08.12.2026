-- Synthetic saturation test. Only run while no pending/running bot jobs exist.
begin;
do $$declare u uuid;a bigint;k bigint;i integer;outcome text;j1 jsonb;j2 jsonb;j3 jsonb;begin
 perform pg_advisory_xact_lock(hashtextextended('yuristim-bot-queue',56));
 if exists(select 1 from public.bot_jobs where state in ('queued','running')) then raise exception 'Refuse test on nonempty queue';end if;
 update public.bot_queue_config set enabled=true,last_poll_at=now();
 for i in 1..34 loop
  u:=gen_random_uuid();a:=900000060000000+i;k:=800000060000000+i;
  insert into auth.users(id,email) values(u,'stage59-load-'||u||'@accounts.yuristim.invalid');
  insert into public.profiles(id,username,display_name,telegram_id,telegram_linked_at) values(u,'test_'||replace(u::text,'-',''),'Synthetic',a,now());
  outcome:=public.stage59_enqueue(u,a,k,'Synthetic queue capacity test','uz',false);
  if i<=32 and outcome<>'queued' or i>32 and outcome<>'full' then raise exception 'Unexpected capacity state % at %',outcome,i;end if;
  update public.bot_jobs set created_at=now()+i*interval '1 millisecond' where update_id=k;
 end loop;
 j1:=public.stage56_claim();j2:=public.stage56_claim();j3:=public.stage56_claim();
 if (j1->>'update_id')::bigint<>800000060000001 or (j2->>'update_id')::bigint<>800000060000002 or j3 is not null then raise exception 'FIFO or parallel limit';end if;
 if not public.stage56_finish((j1->>'id')::uuid,'completed','skipped',null) then raise exception 'Finish failed';end if;
 j3:=public.stage56_claim();
 if (j3->>'update_id')::bigint<>800000060000003 then raise exception 'Next slot not released';end if;
 if (select count(*) from public.bot_jobs where state='running')<>2 then raise exception 'Parallel count';end if;
end$$;
rollback;
select '34 synthetic accounts: 32 accepted, 2 rejected, FIFO and 2 active workers verified' as result;