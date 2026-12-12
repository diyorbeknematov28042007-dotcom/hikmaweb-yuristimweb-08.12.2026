-- Read-only deletion readiness; do not activate irreversible deletion before retention policy approval.
create or replace function public.stage58_deletion_preflight(p_user uuid) returns jsonb language plpgsql security invoker set search_path='' as $$
declare paid boolean; running boolean; queued boolean; owned_objects boolean;
begin
 if not exists(select 1 from public.profiles where id=p_user) then raise exception 'profile_not_found';end if;
 select exists(select 1 from public.credit_lots where user_id=p_user and kind in ('subscription','purchase'))
 or exists(select 1 from public.ai_requests where user_id=p_user and coalesce(cost_usd,0)>0) into paid;
 select exists(select 1 from public.ai_requests where user_id=p_user and status='running') into running;
 select exists(select 1 from public.bot_jobs where user_id=p_user and state in ('queued','running')) or exists(select 1 from public.workspace_jobs where user_id=p_user and state in ('queued','running')) or exists(select 1 from public.work_runs where user_id=p_user and state in ('queued','running')) into queued;
 -- Storage is currently unused. Do not grant storage privileges to this RPC just to inspect it.
 -- Account deletion remains disabled until separate Storage API inspection and retention review.
 return jsonb_build_object('enabled',false,'financial_review',paid,'active_work',running or queued,
 'conversations',(select count(*) from public.ai_conversations where user_id=p_user),
 'messages',(select count(*) from public.ai_messages m join public.ai_conversations c on c.id=m.conversation_id where c.user_id=p_user),
 'login_events',(select count(*) from public.login_events where user_id=p_user),
 'campus_marks',(select count(*) from public.campus_progress where user_id=p_user), 'work_runs',(select count(*) from public.work_runs where user_id=p_user), 'work_steps',(select count(*) from public.work_steps s join public.work_runs r on r.id=s.run_id where r.user_id=p_user));
end$$;
revoke all on function public.stage58_deletion_preflight(uuid) from public,anon,authenticated;
grant execute on function public.stage58_deletion_preflight(uuid) to service_role;
