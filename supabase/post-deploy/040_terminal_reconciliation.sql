-- Apply after successful code deployment. Reconcile only terminal provider requests; never replay them.
begin;
create or replace function public.stage511_sweep() returns integer language plpgsql security invoker set search_path='' as $$
declare total integer:=0;n integer;
begin
 update public.workspace_jobs set state='expired',question=null,finished_at=now(),error_code='queue_expired'
 where state='queued' and expires_at<=now();get diagnostics n=row_count;total:=total+n;
 update public.workspace_jobs j set state=case r.status when 'completed' then 'completed' when 'cancelled' then 'cancelled' else 'failed' end,
 conversation_id=coalesce(r.conversation_id,j.conversation_id),question=null,finished_at=now(),
 error_code=case r.status when 'completed' then null when 'cancelled' then 'cancelled' else 'execution_failed' end
 from public.ai_requests r where j.id=r.id and j.user_id=r.user_id and r.status in ('completed','cancelled','failed')
 and ((j.state='running' and j.lease_until<=now()) or (j.state='interrupted' and j.error_code='execution_unknown'));
 get diagnostics n=row_count;total:=total+n;
 update public.workspace_jobs j set state=case when j.cancel_requested and not exists(select 1 from public.ai_requests r where r.id=j.id) then 'cancelled' else 'interrupted' end,
 question=null,finished_at=now(),error_code=case when j.cancel_requested and not exists(select 1 from public.ai_requests r where r.id=j.id) then 'cancelled' else 'execution_unknown' end
 where state='running' and lease_until<=now();get diagnostics n=row_count;return total+n;
end$$;
create or replace function public.stage56_sweep() returns integer language plpgsql security invoker set search_path='' as $$
declare total integer:=0;n integer;
begin
 update public.bot_jobs set state='expired',question=null,delivery='skipped',finished_at=now(),error_code='queue_expired'
 where state='queued' and expires_at<=now();get diagnostics n=row_count;total:=total+n;
 update public.bot_jobs j set state=case when r.status='completed' then 'completed' else 'failed' end,
 delivery=case when j.delivery='sent' then 'sent' else 'unknown' end,question=null,finished_at=now(),
 error_code=case r.status when 'completed' then null when 'cancelled' then 'cancelled' else 'execution_failed' end
 from public.ai_requests r where j.id=r.id and j.user_id=r.user_id and r.status in ('completed','cancelled','failed')
 and ((j.state='running' and j.lease_until<=now()) or (j.state='interrupted' and j.error_code='execution_unknown'));
 get diagnostics n=row_count;total:=total+n;
 update public.bot_jobs j set state=case when j.cancel_requested and not exists(select 1 from public.ai_requests r where r.id=j.id) then 'failed' else 'interrupted' end,
 question=null,finished_at=now(),delivery=case when j.cancel_requested and not exists(select 1 from public.ai_requests r where r.id=j.id) then 'skipped' else 'unknown' end,
 error_code=case when j.cancel_requested and not exists(select 1 from public.ai_requests r where r.id=j.id) then 'cancelled' else 'execution_unknown' end
 where state='running' and lease_until<=now();get diagnostics n=row_count;return total+n;
end$$;
revoke all on function public.stage511_sweep(),public.stage56_sweep() from public,anon,authenticated;
grant execute on function public.stage511_sweep(),public.stage56_sweep() to service_role;
commit;
