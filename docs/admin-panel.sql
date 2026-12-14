-- Owner-only, read-only statistics. No authentication credentials or conversation content.
create table public.admin_panel_sessions (
 token_hash text primary key check (token_hash ~ '^[a-f0-9]{64}$'),
 expires_at timestamptz not null,
 created_at timestamptz not null default now()
);
alter table public.admin_panel_sessions enable row level security;
revoke all on public.admin_panel_sessions from public,anon,authenticated;
grant select,insert,delete on public.admin_panel_sessions to service_role;

create function public.admin_panel_snapshot(p_offset integer default 0,p_limit integer default 25,p_search text default '')
returns jsonb language sql stable security invoker set search_path='' as $$
 with filtered as (
  select p.id,p.username,p.display_name,p.telegram_id,p.telegram_linked_at,p.onboarding_completed,p.created_at
  from public.profiles p
  where coalesce(p_search,'')='' or strpos(lower(coalesce(p.username,'')),lower(p_search))>0
  or strpos(lower(coalesce(p.display_name,'')),lower(p_search))>0
  or strpos(coalesce(p.telegram_id::text,''),p_search)>0
 ), page as (
  select * from filtered order by created_at desc,id desc
  limit greatest(1,least(coalesce(p_limit,25),50)) offset greatest(0,least(coalesce(p_offset,0),100000))
 ), details as (
  select p.username,p.display_name,p.telegram_id::text as telegram_id,p.telegram_linked_at,p.onboarding_completed,p.created_at,
   l.last_login,l.login_count,r.request_count,r.completed_count,r.failed_count,
   coalesce(r.charged,0)+coalesce(v.charged,0) as charged,
   v.voice_count,coalesce(b.balance,0) as balance
  from page p
  left join lateral (select max(created_at) last_login,count(*) login_count from public.login_events where user_id=p.id) l on true
  left join lateral (select count(*) request_count,count(*) filter(where status='completed') completed_count,count(*) filter(where status='failed') failed_count,sum(charged) charged from public.ai_requests where user_id=p.id) r on true
  left join lateral (select count(*) voice_count,sum(charged) charged from public.live_voice_credit_sessions where user_id=p.id) v on true
  left join lateral (select sum(remaining) balance from public.credit_lots where user_id=p.id and starts_at<=now() and (expires_at is null or expires_at>now())) b on true
 )
 select jsonb_build_object(
  'total',(select count(*) from public.profiles),
  'completed',(select count(*) from public.profiles where onboarding_completed),
  'linked',(select count(*) from public.profiles where telegram_id is not null),
  'new_7d',(select count(*) from public.profiles where created_at>=now()-interval '7 days'),
  'login_active_7d',(select count(distinct l.user_id) from public.login_events l join public.profiles p on p.id=l.user_id where l.created_at>=now()-interval '7 days'),
  'requests_24h',(select count(*) from public.ai_requests where created_at>=now()-interval '24 hours'),
  'requests_total',(select count(*) from public.ai_requests),
  'voice_sessions_total',(select count(*) from public.live_voice_credit_sessions),
  'matched',(select count(*) from filtered),
  'users',coalesce((select jsonb_agg(to_jsonb(d) order by d.created_at desc,d.username) from details d),'[]'::jsonb),
  'as_of',now()
 )
$$;
revoke all on function public.admin_panel_snapshot(integer,integer,text) from public,anon,authenticated;
grant execute on function public.admin_panel_snapshot(integer,integer,text) to service_role;
