-- Stage 05.2: reduce network round trips without relaxing session or owner checks.
create index if not exists ai_conversations_active_order on public.ai_conversations(user_id,pinned_at desc nulls last,updated_at desc,id) where deleted_at is null and archived_at is null;
create index if not exists ai_conversations_archive_order on public.ai_conversations(user_id,updated_at desc,id) where deleted_at is null and archived_at is not null;
create function public.stage52_bootstrap(p_user uuid) returns jsonb language plpgsql security invoker set search_path='' as $$
declare p jsonb; m jsonb;
begin
 p:=public.stage4_profile(p_user);
 select coalesce(jsonb_agg(jsonb_build_object('mode',a.mode,'provider',a.provider,'model',a.model,'enabled',a.enabled and c.enabled,'free_preview',a.free_preview)),'[]'::jsonb) into m from public.ai_modes a join public.ai_capacity c on c.provider=a.provider;
 return jsonb_build_object('profile',p,'status',jsonb_build_object('balance',p->'balance','pro',p->'pro','modes',m),'conversations',public.stage3_list(p_user,'',false,0));
end$$;
create function public.stage52_history(p_user uuid,p_thread uuid,p_after bigint default null) returns jsonb language plpgsql security invoker set search_path='' as $$
declare out jsonb;
begin
 if not exists(select 1 from public.ai_conversations where id=p_thread and user_id=p_user and deleted_at is null) then raise exception 'thread_not_found';end if;
 if p_after is null then
 select coalesce(jsonb_agg(to_jsonb(q) order by q.id),'[]'::jsonb) into out from (select id,role,content,mode,request_id,created_at from public.ai_messages where conversation_id=p_thread order by id desc limit 200) q;
 else
 select coalesce(jsonb_agg(to_jsonb(q) order by q.id),'[]'::jsonb) into out from (select id,role,content,mode,request_id,created_at from public.ai_messages where conversation_id=p_thread and id>p_after order by id limit 200) q;
 end if;
 return out;
end$$;
create function public.stage52_authorize(p_user uuid,p_session uuid) returns jsonb language sql security definer set search_path='' as $$
 select jsonb_build_object('deadline',public.stage5_session_deadline(p_user,p_session),'profile',(select jsonb_build_object('id',id,'display_name',display_name,'onboarding_completed',onboarding_completed) from public.profiles where id=p_user))
$$;
revoke all on function public.stage52_bootstrap(uuid),public.stage52_history(uuid,uuid,bigint),public.stage52_authorize(uuid,uuid) from public,anon,authenticated;
grant execute on function public.stage52_bootstrap(uuid),public.stage52_history(uuid,uuid,bigint),public.stage52_authorize(uuid,uuid) to service_role;
