
create function public.stage21_status(p_user uuid) returns jsonb language plpgsql security invoker set search_path='' as $$
declare balance bigint; pro boolean; modes jsonb;
begin
 perform public.stage2_recover_stale(p_user);
 balance:=public.stage2_balance(p_user);
 pro:=public.stage2_subscription_active(p_user);
 select coalesce(jsonb_agg(jsonb_build_object('mode',m.mode,'provider',m.provider,'model',m.model,'enabled',m.enabled and c.enabled)),'[]'::jsonb) into modes
 from public.ai_modes m join public.ai_capacity c on c.provider=m.provider;
 return jsonb_build_object('balance',balance,'pro',pro,'modes',modes);
end$$;
revoke all on function public.stage21_status(uuid) from public,anon,authenticated;
grant execute on function public.stage21_status(uuid) to service_role;
