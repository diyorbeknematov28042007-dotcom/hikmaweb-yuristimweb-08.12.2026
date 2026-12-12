-- Stage 05.3: account-controlled sessions and immediate app-side revocation.
create table public.revoked_app_sessions (
 session_id uuid primary key,
 user_id uuid not null references public.profiles(id) on delete cascade,
 revoked_at timestamptz not null default now(),
 expires_at timestamptz not null
);
alter table public.revoked_app_sessions enable row level security;
revoke all on public.revoked_app_sessions from public,anon,authenticated;
grant select,insert,delete on public.revoked_app_sessions to service_role;
create index revoked_app_sessions_expiry on public.revoked_app_sessions(expires_at);
create or replace function public.stage5_session_deadline(p_user uuid,p_session uuid) returns timestamptz language sql security definer set search_path='' as $$
 select least(s.created_at+interval '24 hours',coalesce(s.not_after,'infinity'::timestamptz)) from auth.sessions s where s.id=p_session and s.user_id=p_user
 and least(s.created_at+interval '24 hours',coalesce(s.not_after,'infinity'::timestamptz))>now()
 and not exists(select 1 from public.revoked_app_sessions r where r.session_id=s.id and r.user_id=s.user_id)
$$;
create function public.stage53_sessions(p_user uuid,p_current uuid) returns jsonb language plpgsql security definer set search_path='' as $$
begin
 if public.stage5_session_deadline(p_user,p_current) is null then raise exception 'session_expired';end if;
 return coalesce((select jsonb_agg(to_jsonb(q) order by q.current_session desc,q.created_at desc) from (
 select s.id,s.created_at,least(s.created_at+interval '24 hours',coalesce(s.not_after,'infinity'::timestamptz)) as expires_at,
 s.id=p_current as current_session,e.method,e.platform from auth.sessions s left join public.login_events e on e.session_id=s.id and e.user_id=p_user
 where s.user_id=p_user and least(s.created_at+interval '24 hours',coalesce(s.not_after,'infinity'::timestamptz))>now()
 and not exists(select 1 from public.revoked_app_sessions r where r.session_id=s.id and r.user_id=p_user)
 order by (s.id=p_current) desc,s.created_at desc limit 100) q),'[]'::jsonb);
end$$;
create function public.stage53_revoke(p_user uuid,p_current uuid,p_target uuid default null) returns integer language plpgsql security definer set search_path='' as $$
declare n integer;
begin
 perform pg_advisory_xact_lock(hashtextextended(p_user::text,53));
 if public.stage5_session_deadline(p_user,p_current) is null then raise exception 'session_expired';end if;
 if p_target=p_current then raise exception 'invalid_request';end if;
 insert into public.revoked_app_sessions(session_id,user_id,expires_at)
 select s.id,p_user,least(s.created_at+interval '24 hours',coalesce(s.not_after,'infinity'::timestamptz))
 from auth.sessions s where s.user_id=p_user and s.id<>p_current and (p_target is null or s.id=p_target)
 and least(s.created_at+interval '24 hours',coalesce(s.not_after,'infinity'::timestamptz))>now()
 on conflict(session_id) do nothing;
 get diagnostics n=row_count;
 delete from public.revoked_app_sessions where user_id=p_user and expires_at<=now();
 return n;
end$$;
-- Browser uses the server API; direct authenticated profile reads would bypass the app deadline.
revoke select on public.profiles from anon,authenticated;
revoke all on function public.stage5_session_deadline(uuid,uuid),public.stage53_sessions(uuid,uuid),public.stage53_revoke(uuid,uuid,uuid) from public,anon,authenticated;
grant execute on function public.stage5_session_deadline(uuid,uuid),public.stage53_sessions(uuid,uuid),public.stage53_revoke(uuid,uuid,uuid) to service_role;
