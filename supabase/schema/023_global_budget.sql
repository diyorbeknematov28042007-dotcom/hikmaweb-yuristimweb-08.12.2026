create table public.ai_budget_policy(
 singleton boolean primary key default true check(singleton),
 daily_usd numeric(16,6) not null default 0 check(daily_usd>=0),
 monthly_usd numeric(16,6) not null default 0 check(monthly_usd>=0),
 updated_at timestamptz not null default now()
);
insert into public.ai_budget_policy(singleton) values(true);
-- Keep the accounting independent of request cleanup and account deletion.
create table public.ai_budget_permits(
 request_id uuid not null,
 attempt integer not null check(attempt>0),
 provider text not null check(provider in ('gemini','openai')),
 amount_usd numeric(20,8) not null check(amount_usd>=0),
 created_at timestamptz not null default now(),
 primary key(request_id,attempt)
);
create index ai_budget_permits_time on public.ai_budget_permits(created_at) where amount_usd>0;
alter table public.ai_budget_policy enable row level security;
alter table public.ai_budget_permits enable row level security;
revoke all on public.ai_budget_policy,public.ai_budget_permits from public,anon,authenticated;
grant select,update on public.ai_budget_policy to service_role;
grant select,insert on public.ai_budget_permits to service_role;
create function public.stage55_budget_permit(p_user uuid,p_request uuid,p_attempt integer) returns text language plpgsql security invoker set search_path='' as $$
declare r public.ai_requests%rowtype; m public.ai_modes%rowtype; b public.ai_budget_policy%rowtype; s jsonb; amount numeric; day_used numeric; month_used numeric; ts timestamptz;
begin
 select * into r from public.ai_requests where id=p_request and user_id=p_user and status='running' and not cancel_requested;
 if not found then return 'invalid';end if;
 if not exists(select 1 from public.ai_attempts a join public.ai_admission j on j.request_id=a.request_id where a.request_id=p_request and a.attempt=p_attempt and j.state='active' and j.attempts=p_attempt and j.expires_at>now()) then return 'invalid';end if;
 select * into m from public.ai_modes where mode=r.mode and provider=r.provider and model=r.model and enabled;
 if not found then return 'invalid';end if;
 s:=r.pricing_snapshot;
 if s is null or (s->>'free_preview')::boolean is distinct from m.free_preview then return 'invalid';end if;
 if m.free_preview then
  if r.mode<>'chat' or r.provider<>'gemini' then return 'invalid';end if;
  amount:=0;
 else
  if (s->>'input')::numeric is distinct from m.input_usd_per_million or (s->>'output')::numeric is distinct from m.output_usd_per_million or (s->>'max_input_tokens')::integer is distinct from m.max_input_tokens or (s->>'max_output_tokens')::integer is distinct from m.max_output_tokens then return 'invalid';end if;
  if m.input_usd_per_million is null or m.output_usd_per_million is null or m.input_usd_per_million<=0 or m.output_usd_per_million<=0 then return 'invalid';end if;
  amount:=ceil((m.max_input_tokens*m.input_usd_per_million+m.max_output_tokens*m.output_usd_per_million)/1000000*100000000)/100000000;
 end if;
 select * into b from public.ai_budget_policy where singleton for update;
 if not found then return 'invalid';end if;
 if exists(select 1 from public.ai_budget_permits where request_id=p_request and attempt=p_attempt) then return 'duplicate';end if;
 ts:=clock_timestamp();
 if amount>0 then
  select coalesce(sum(amount_usd),0) into day_used from public.ai_budget_permits where amount_usd>0 and created_at>=date_trunc('day',ts at time zone 'UTC') at time zone 'UTC';
  select coalesce(sum(amount_usd),0) into month_used from public.ai_budget_permits where amount_usd>0 and created_at>=date_trunc('month',ts at time zone 'UTC') at time zone 'UTC';
  if day_used+amount>b.daily_usd or month_used+amount>b.monthly_usd then return 'limit';end if;
 end if;
 insert into public.ai_budget_permits(request_id,attempt,provider,amount_usd,created_at) values(p_request,p_attempt,r.provider,amount,ts);
 return 'allowed';
end$$;
revoke all on function public.stage55_budget_permit(uuid,uuid,integer) from public,anon,authenticated;
grant execute on function public.stage55_budget_permit(uuid,uuid,integer) to service_role;