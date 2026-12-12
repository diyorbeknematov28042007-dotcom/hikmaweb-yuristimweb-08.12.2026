-- Fresh Telegram authentication, single-use password recovery; never trust a browser flag.
create table public.password_recovery_claims(
 session_id uuid primary key,
 user_id uuid not null references public.profiles(id) on delete cascade,
 claimed_at timestamptz not null default now()
);
alter table public.password_recovery_claims enable row level security;
revoke all on public.password_recovery_claims from public,anon,authenticated;
grant select,insert,delete on public.password_recovery_claims to service_role;
create function public.stage53_recovery_allowed(p_user uuid,p_session uuid) returns boolean language sql security invoker set search_path='' as $$
 select public.stage5_session_deadline(p_user,p_session) is not null
 and exists(select 1 from public.login_events e join public.profiles p on p.id=e.user_id where e.session_id=p_session and e.user_id=p_user and e.method in ('telegram_oidc','telegram_mini') and e.created_at>now()-interval '5 minutes' and p.onboarding_completed and p.telegram_id is not null)
 and not exists(select 1 from public.password_recovery_claims c where c.session_id=p_session)
$$;
create function public.stage53_claim_recovery(p_user uuid,p_session uuid) returns boolean language plpgsql security invoker set search_path='' as $$
declare n integer;
begin
 perform pg_advisory_xact_lock(hashtextextended(p_user::text,53));
 if not public.stage53_recovery_allowed(p_user,p_session) then return false;end if;
 insert into public.password_recovery_claims(session_id,user_id) values(p_session,p_user) on conflict do nothing;
 get diagnostics n=row_count;
 delete from public.password_recovery_claims where user_id=p_user and claimed_at<now()-interval '1 day';
 return n=1;
end$$;
revoke all on function public.stage53_recovery_allowed(uuid,uuid),public.stage53_claim_recovery(uuid,uuid) from public,anon,authenticated;
grant execute on function public.stage53_recovery_allowed(uuid,uuid),public.stage53_claim_recovery(uuid,uuid) to service_role;
