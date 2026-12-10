alter table public.credit_events add column balance_delta bigint generated always as (case when kind='charge' then 0 else amount end) stored;
alter table public.credit_lots add column starts_at timestamptz not null default now();
alter table public.credit_lots add constraint credit_lots_valid_time check(expires_at is null or expires_at>starts_at);
create function public.stage2_subscription_active(p_user uuid) returns boolean language sql security invoker set search_path='' as $$
 select exists(select 1 from public.credit_lots where user_id=p_user and kind='subscription' and starts_at<=now() and expires_at>now())
$$;
revoke all on function public.stage2_subscription_active(uuid) from public,anon,authenticated;
grant execute on function public.stage2_subscription_active(uuid) to service_role;
