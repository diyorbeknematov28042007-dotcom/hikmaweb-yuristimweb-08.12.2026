create table public.login_events(
 session_id uuid primary key,
 user_id uuid not null references public.profiles(id) on delete cascade,
 method text not null check(method in ('password','telegram_oidc','telegram_mini')),
 platform text not null check(platform in ('web','mini')),
 created_at timestamptz not null default now(),
 notification text not null default 'pending' check(notification in ('pending','sent','failed','skipped'))
);
create index login_events_user_time on public.login_events(user_id,created_at desc);
alter table public.login_events enable row level security;
revoke all on public.login_events from public,anon,authenticated;
grant select,insert,update,delete on public.login_events to service_role;
create function public.stage5_session_deadline(p_user uuid,p_session uuid) returns timestamptz language sql security definer set search_path='' as $$
 select least(s.created_at+interval '24 hours',coalesce(s.not_after,'infinity'::timestamptz)) from auth.sessions s where s.id=p_session and s.user_id=p_user and least(s.created_at+interval '24 hours',coalesce(s.not_after,'infinity'::timestamptz))>now()
$$;
revoke all on function public.stage5_session_deadline(uuid,uuid) from public,anon,authenticated;
grant execute on function public.stage5_session_deadline(uuid,uuid) to service_role;
