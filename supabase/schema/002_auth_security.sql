create table public.telegram_auth_proofs (proof text primary key check (proof ~ '^[a-f0-9]{64}$'), expires_at timestamptz not null);
alter table public.telegram_auth_proofs enable row level security;
revoke all on public.telegram_auth_proofs from public, anon, authenticated;
grant select, insert, delete on public.telegram_auth_proofs to service_role;
create table public.auth_rate_limits (bucket text primary key, hits integer not null, expires_at timestamptz not null);
alter table public.auth_rate_limits enable row level security;
revoke all on public.auth_rate_limits from public, anon, authenticated;
grant select, insert, update, delete on public.auth_rate_limits to service_role;
create function public.take_auth_rate_limit(p_bucket text,p_limit integer,p_seconds integer) returns boolean language plpgsql security invoker set search_path = '' as $$
declare n integer;
begin
delete from public.auth_rate_limits where expires_at < now() and bucket <> p_bucket;
insert into public.auth_rate_limits(bucket,hits,expires_at) values(p_bucket,1,now()+make_interval(secs=>p_seconds))
on conflict(bucket) do update set hits=case when public.auth_rate_limits.expires_at <= now() then 1 else public.auth_rate_limits.hits+1 end, expires_at=case when public.auth_rate_limits.expires_at <= now() then now()+make_interval(secs=>p_seconds) else public.auth_rate_limits.expires_at end
returning hits into n;
return n <= p_limit;
end; $$;
revoke all on function public.take_auth_rate_limit(text,integer,integer) from public, anon, authenticated;
grant execute on function public.take_auth_rate_limit(text,integer,integer) to service_role;