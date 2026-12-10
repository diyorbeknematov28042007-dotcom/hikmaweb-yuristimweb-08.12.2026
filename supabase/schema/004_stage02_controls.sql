
alter table public.ai_requests add column cancel_requested boolean not null default false;
create table public.legal_sources (
 id uuid primary key default gen_random_uuid(), title text not null, official_url text not null check(official_url ~ '^https://(www\.)?lex\.uz/'),
 article text not null, excerpt text not null check(char_length(excerpt) between 1 and 24000),
 verified_at timestamptz not null, active boolean not null default false,
 unique(official_url,article)
);
alter table public.legal_sources enable row level security;
revoke all on public.legal_sources from public,anon,authenticated;
grant select,insert,update,delete on public.legal_sources to service_role;
create function public.stage2_cancel(p_user uuid,p_request uuid) returns boolean language plpgsql security invoker set search_path='' as $$
begin
 update public.ai_requests set cancel_requested=true where id=p_request and user_id=p_user and status='running';
 return found;
end$$;
create function public.stage2_grant_subscription(p_user uuid,p_key text,p_start timestamptz) returns uuid language plpgsql security invoker set search_path='' as $$
declare gid uuid; begin
 if p_start is null or p_key is null or length(p_key)<8 then raise exception 'invalid_grant'; end if;
 perform pg_advisory_xact_lock(hashtextextended(p_user::text,2));
 perform public.stage2_weekly(p_user);
 if exists(select 1 from public.credit_lots where user_id=p_user and kind='subscription' and expires_at>p_start and grant_key<>'subscription:'||p_key) then raise exception 'subscription_exists'; end if;
 insert into public.credit_lots(user_id,kind,grant_key,granted,remaining,expires_at) values(p_user,'subscription','subscription:'||p_key,70000,70000,p_start+interval '30 days') on conflict(user_id,grant_key) do nothing returning id into gid;
 if gid is not null then insert into public.credit_events(user_id,kind,amount) values(p_user,'grant',70000);else select id into gid from public.credit_lots where user_id=p_user and grant_key='subscription:'||p_key;end if;return gid;
end$$;
create function public.stage2_recover_stale(p_user uuid) returns integer language plpgsql security invoker set search_path='' as $$
declare req record; n integer:=0;begin
 perform pg_advisory_xact_lock(hashtextextended(p_user::text,2));
 for req in select id from public.ai_requests where user_id=p_user and status='running' and created_at<now()-interval '20 minutes' loop
 perform public.stage2_finish(p_user,req.id,'failed',0,null,null,null,null,null,'stale_unknown_usage');n:=n+1;
 end loop;return n;
end$$;
revoke all on function public.stage2_cancel(uuid,uuid),public.stage2_grant_subscription(uuid,text,timestamptz),public.stage2_recover_stale(uuid) from public,anon,authenticated;
grant execute on function public.stage2_cancel(uuid,uuid),public.stage2_grant_subscription(uuid,text,timestamptz),public.stage2_recover_stale(uuid) to service_role;
