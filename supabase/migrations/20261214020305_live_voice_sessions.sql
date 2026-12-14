-- Additive, service-only leases. No existing profiles, credits or AI settings change.
create table public.live_voice_sessions (
 id uuid primary key,
 user_id uuid not null references auth.users(id) on delete cascade,
 lang text not null check (lang in ('uz','ru','en')),
 state text not null default 'pending' check (state in ('pending','ready','active','closed','failed')),
 grant_data jsonb,
 lease_until timestamptz not null,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
alter table public.live_voice_sessions enable row level security;
revoke all on public.live_voice_sessions from public,anon,authenticated;
grant all on public.live_voice_sessions to service_role;
create index live_voice_sessions_active on public.live_voice_sessions (lease_until,user_id) where state in ('pending','ready','active');
create index live_voice_sessions_user on public.live_voice_sessions (user_id);

-- One lock covers global concurrency and per-account admission across Vercel instances.
create function public.live_voice_admit_v1(p_user uuid,p_session uuid,p_lang text)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare s public.live_voice_sessions; n timestamptz:=clock_timestamp();
begin
 if p_user is null or p_session is null or p_lang not in ('uz','ru','en') or p_lang is null then raise exception 'invalid_request'; end if;
 perform pg_advisory_xact_lock(hashtextextended('yuristim-live-v1',0));
 -- Keep expired session metadata for at most one day; tokens are erased on expiry.
 delete from public.live_voice_sessions where lease_until<n-interval '1 day';
 update public.live_voice_sessions set state='closed',grant_data=null,updated_at=n
 where state in ('pending','ready','active') and lease_until<=n;
 select * into s from public.live_voice_sessions where id=p_session;
 if found then
  if s.user_id<>p_user or s.lang<>p_lang then return jsonb_build_object('state','invalid'); end if;
  if s.state='ready' and (s.grant_data->>'connect_before')::timestamptz>n then return jsonb_build_object('state','ready','grant',s.grant_data); end if;
  return jsonb_build_object('state',case when s.state='pending' then 'pending' when s.state in ('ready','active') then 'busy' else 'expired' end);
 end if;
 if exists(select 1 from public.live_voice_sessions where user_id=p_user and state in ('pending','ready','active')) then return jsonb_build_object('state','busy'); end if;
 if (select count(*) from public.live_voice_sessions where state in ('pending','ready','active'))>=2 then return jsonb_build_object('state','full'); end if;
 -- Separate short-window abuse guard, not a successful-session allowance.
 if not public.take_auth_rate_limit('live-attempt:user:'||p_user::text,6,60) then return jsonb_build_object('state','limited'); end if;
 if not public.take_auth_rate_limit('live-attempt:global',12,60) then return jsonb_build_object('state','limited'); end if;
 insert into public.live_voice_sessions(id,user_id,lang,lease_until) values(p_session,p_user,p_lang,n+interval '20 seconds');
 return jsonb_build_object('state','admitted');
end $$;

create function public.live_voice_ready_v1(p_user uuid,p_session uuid,p_grant jsonb)
returns boolean language plpgsql security invoker set search_path='' as $$
declare n timestamptz:=clock_timestamp(); expiry timestamptz;
begin
 expiry:=(p_grant->>'expires_at')::timestamptz;
 if p_grant is null or p_grant->>'token' is null or p_grant->>'session_id' is null or p_grant->>'model' is null or expiry is null or expiry<=n or expiry>n+interval '150 seconds' or p_grant->>'session_id'<>p_session::text
 or p_grant->>'model'<>'gemini-3.8-live' or char_length(p_grant->>'token') not between 20 and 8204 or not (p_grant->>'token' ~ '^auth_tokens/[-[:alnum:]_.]+$') then return false; end if;
 update public.live_voice_sessions set state='ready',grant_data=p_grant,lease_until=expiry,updated_at=n
 where id=p_session and user_id=p_user and state='pending' and lease_until>n;
 return found;
end $$;

create function public.live_voice_update_v1(p_user uuid,p_session uuid,p_state text)
returns boolean language plpgsql security invoker set search_path='' as $$
begin
 if p_state not in ('active','closed','failed') or p_state is null then raise exception 'invalid_request'; end if;
 -- Do not let a late setup acknowledgement reactivate a closed session.
 update public.live_voice_sessions set state=p_state,grant_data=null,updated_at=clock_timestamp(),
 lease_until=case when p_state='active' then lease_until else clock_timestamp() end
 where id=p_session and user_id=p_user and state in ('pending','ready','active')
 and (p_state<>'active' or (state in ('ready','active') and lease_until>clock_timestamp()));
 return found;
end $$;
revoke all on function public.live_voice_admit_v1(uuid,uuid,text) from public,anon,authenticated;
revoke all on function public.live_voice_ready_v1(uuid,uuid,jsonb) from public,anon,authenticated;
revoke all on function public.live_voice_update_v1(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.live_voice_admit_v1(uuid,uuid,text) to service_role;
grant execute on function public.live_voice_ready_v1(uuid,uuid,jsonb) to service_role;
grant execute on function public.live_voice_update_v1(uuid,uuid,text) to service_role;
