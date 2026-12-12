create table public.ops_incidents(
 code text primary key check(code in ('stale_requests','provider_failures','settlement_failures','budget_exhausted','reconciliation_unhealthy')),
 active boolean not null,
 affected_count bigint not null check(affected_count>=0),
 opened_at timestamptz,
 checked_at timestamptz not null default now(),
 resolved_at timestamptz
);
alter table public.ops_incidents enable row level security;
revoke all on public.ops_incidents from public,anon,authenticated;
grant select on public.ops_incidents to service_role;
create function public.stage55_ops_scan() returns jsonb language plpgsql security invoker set search_path='' as $$
declare ts timestamptz:=clock_timestamp(); item record; n bigint; issues integer:=0;
begin
 perform pg_advisory_xact_lock(hashtextextended('yuristim-ops-scan',55));
 for item in
  select 'stale_requests'::text code,count(*) n from public.ai_requests where status='running' and created_at<ts-interval '25 minutes'
  union all select 'provider_failures',count(*) from public.ai_requests where finished_at>=ts-interval '15 minutes' and status='failed' and error_code ~ '^provider_(rate|unavailable|billing|credentials|failed|incomplete)'
  union all select 'settlement_failures',count(*) from public.ai_requests where finished_at>=ts-interval '30 minutes' and error_code in ('stale_unknown_usage','cost_above_reserve')
  union all select 'budget_exhausted',count(*) from public.ai_requests where finished_at>=ts-interval '15 minutes' and error_code like 'budget_limit%'
  union all select 'reconciliation_unhealthy',case when exists(select 1 from cron.job j join cron.job_run_details d on d.jobid=j.jobid where j.jobname='yuristim-reconcile-stale-v1' and j.active and d.status='succeeded' and d.end_time>=ts-interval '20 minutes') then 0::bigint else 1::bigint end
 loop
  n:=item.n; if item.code='provider_failures' and n<3 then n:=0;end if;
  insert into public.ops_incidents(code,active,affected_count,opened_at,checked_at,resolved_at) values(item.code,n>0,n,case when n>0 then ts end,ts,null)
  on conflict(code) do update set active=excluded.active,affected_count=excluded.affected_count,checked_at=ts,
  opened_at=case when excluded.active and not ops_incidents.active then ts else ops_incidents.opened_at end,
  resolved_at=case when excluded.active then null when ops_incidents.active then ts else ops_incidents.resolved_at end;
  if n>0 then issues:=issues+1;end if;
 end loop;
 return jsonb_build_object('active_incidents',issues);
end$$;
revoke all on function public.stage55_ops_scan() from public,anon,authenticated;
select cron.schedule('yuristim-ops-scan-v1','*/5 * * * *','select public.stage55_ops_scan()');
