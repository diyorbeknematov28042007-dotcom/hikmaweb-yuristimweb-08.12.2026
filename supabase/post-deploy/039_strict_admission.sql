-- Apply ONLY after all production workers use stage515_begin with p_durable=true.
-- Verify deployed source commit, stop old-version traffic, and drain running jobs first.
begin;
do $$begin
 if exists(select 1 from public.ai_requests where status='running')
 or exists(select 1 from public.bot_jobs where state='running')
 or exists(select 1 from public.workspace_jobs where state='running')
 then raise exception 'Stop: running jobs remain; do not remove compatibility';end if;
end$$;
create or replace function public.stage2_begin(p_user uuid,p_request uuid,p_thread uuid,p_mode text,p_platform text,p_provider text,p_model text,p_reserve bigint,p_text text,p_regenerate boolean default false) returns uuid language sql set search_path='' as $$
select public.stage515_begin(p_user,p_request,p_thread,p_mode,p_platform,p_provider,p_model,p_reserve,p_text,p_regenerate,false)
$$;
revoke all on function public.stage2_begin(uuid,uuid,uuid,text,text,text,text,bigint,text,boolean) from public,anon,authenticated;
grant execute on function public.stage2_begin(uuid,uuid,uuid,text,text,text,text,bigint,text,boolean) to service_role;
commit;
