-- Read-only release audit. No private content or identity fields.
select count(*) as public_tables,count(*) filter(where not relrowsecurity) as missing_rls
from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and relkind in ('r','p');
select grantee,count(*) as write_grants from information_schema.role_table_grants
where table_schema='public' and grantee in ('anon','authenticated') and privilege_type in ('INSERT','UPDATE','DELETE','TRUNCATE') group by grantee;
select count(*) as exposed_stage_rpcs from pg_proc p join pg_namespace n on n.oid=p.pronamespace
where n.nspname='public' and proname like 'stage%' and (has_function_privilege('anon',p.oid,'EXECUTE') or has_function_privilege('authenticated',p.oid,'EXECUTE'));
select mode,enabled,free_preview from public.ai_modes;
select daily_usd,monthly_usd from public.ai_budget_policy;
select 'bot' as channel,enabled,canary_enabled,last_poll_at from public.bot_queue_config
union all select 'workspace',enabled,canary_enabled,last_poll_at from public.workspace_queue_config;
select code,active,affected_count,checked_at from public.ops_incidents order by code;
select status,count(*) as runs from cron.job_run_details where end_time>now()-interval '1 day' group by status;

-- Work pipeline aggregate recovery inventory. No identifiers, prompts or checkpoints.
select enabled as work_pipeline_enabled from public.work_pipeline_config where singleton;
select state,count(*) as runs from public.work_runs group by state order by state;
select case
 when s.state='running' and s.lease_until>now() then 'active_lease'
 when a.id is null then 'no_request_record'
 when a.status in ('running','review') then 'accounting_unresolved'
 when a.status in ('completed','failed','cancelled') then 'terminal_request'
 else 'unclassified' end as recovery_category,count(*) as steps
from public.work_steps s join public.work_runs r on r.id=s.run_id
left join public.ai_requests a on a.id=s.id and a.user_id=r.user_id
where s.state in ('running','interrupted')
group by 1 order by 1;
select count(*) as active_runs_without_approved_ceiling
from public.work_runs where state in ('queued','running') and max_credits=0;
