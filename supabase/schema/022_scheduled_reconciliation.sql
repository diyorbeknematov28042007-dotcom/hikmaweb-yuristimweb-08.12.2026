create extension if not exists pg_cron with schema pg_catalog;
grant usage on schema cron to postgres;
grant all privileges on all tables in schema cron to postgres;
create index if not exists stage54_stale_requests on public.ai_requests(created_at,user_id) where status='running';
create function public.stage54_reconcile_stale() returns jsonb language plpgsql security invoker set search_path='' as $$
declare u uuid;n integer:=0;failed integer:=0;
begin
 for u in select user_id from public.ai_requests where status='running' and created_at<now()-interval '20 minutes' group by user_id order by min(created_at) limit 25 loop
  if pg_try_advisory_xact_lock(hashtextextended(u::text,2)) then
   begin
    n:=n+public.stage2_recover_stale(u);
   exception when others then failed:=failed+1;
   end;
  end if;
 end loop;
 if failed>0 then raise warning 'Yuristim reconciliation failed for % account(s)',failed;end if;
 return jsonb_build_object('reconciled',n,'failed',failed);
end$$;
revoke all on function public.stage54_reconcile_stale() from public,anon,authenticated;
grant execute on function public.stage54_reconcile_stale() to service_role;
select cron.schedule('yuristim-reconcile-stale-v1','*/5 * * * *','select public.stage54_reconcile_stale()');
