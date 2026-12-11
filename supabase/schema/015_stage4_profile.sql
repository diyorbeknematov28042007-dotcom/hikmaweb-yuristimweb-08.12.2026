alter table public.profiles add column preferred_language text check(preferred_language in ('uz','ru','en')),add column preferred_theme text check(preferred_theme in ('light','dark','system'));
create index if not exists stage4_credit_events_user_id on public.credit_events(user_id,id desc);
create or replace function public.stage4_profile(p_user uuid) returns jsonb language plpgsql security invoker set search_path='' as $$
declare p public.profiles%rowtype; b bigint; lots jsonb; sub_end timestamptz;
begin
 select * into p from public.profiles where id=p_user and onboarding_completed;
 if not found then raise exception 'profile_incomplete';end if;
 perform public.stage2_recover_stale(p_user);
 b:=public.stage2_balance(p_user);
 select coalesce(jsonb_agg(jsonb_build_object('kind',kind,'remaining',remaining,'granted',granted,'expires_at',expires_at) order by expires_at nulls last),'[]'::jsonb) into lots from public.credit_lots where user_id=p_user and (expires_at is null or expires_at>now());
 select max(expires_at) into sub_end from public.credit_lots where user_id=p_user and kind='subscription' and starts_at<=now() and expires_at>now();
 return jsonb_build_object('display_name',p.display_name,'username',p.username,'telegram_linked',p.telegram_id is not null,'telegram_linked_at',p.telegram_linked_at,'created_at',p.created_at,'language',p.preferred_language,'theme',p.preferred_theme,'balance',b,'lots',lots,'pro',sub_end is not null,'subscription_until',sub_end);
end$$;
revoke all on function public.stage4_profile(uuid) from public,anon,authenticated;
grant execute on function public.stage4_profile(uuid) to service_role;