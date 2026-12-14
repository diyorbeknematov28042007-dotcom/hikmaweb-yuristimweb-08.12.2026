-- The price row starts disabled. The wallet and text billing keep their existing contracts.
create table public.live_voice_credit_price (
 singleton boolean primary key default true check (singleton),
 enabled boolean not null default false,
 usd_uzs numeric(18,6),
 max_session_usd numeric(16,8),
 text_in numeric(16,8),
 audio_in numeric(16,8),
 text_cached numeric(16,8),
 audio_cached numeric(16,8),
 text_out numeric(16,8),
 audio_out numeric(16,8),
 check (not enabled or (
  usd_uzs is not null and usd_uzs > 0 and max_session_usd is not null and max_session_usd > 0
  and text_in is not null and audio_in is not null and text_in > 0 and audio_in > 0
  and text_cached is not null and audio_cached is not null
  and text_cached between 0 and text_in and audio_cached between 0 and audio_in
  and text_out is not null and audio_out is not null and text_out > 0 and audio_out > 0
  and ceil(max_session_usd * usd_uzs * 4) between 1 and 100000000
 ))
);
insert into public.live_voice_credit_price(singleton) values (true);

create table public.live_voice_credit_sessions (
 id uuid primary key,
 user_id uuid not null references public.profiles(id) on delete cascade,
 ticket_hash text not null,
 state text not null check (state in ('reserved','active','settled')),
 connect_before timestamptz not null,
 expires_at timestamptz not null,
 price jsonb not null,
 reserved bigint not null check (reserved > 0),
 allocations jsonb not null,
 used_usd numeric(30,14) not null default 0,
 turn_count integer not null default 0,
 charged bigint,
 created_at timestamptz not null default now(),
 settled_at timestamptz
);
create index live_voice_credit_due on public.live_voice_credit_sessions(expires_at) where state <> 'settled';
alter table public.credit_events add column live_session_id uuid
 references public.live_voice_credit_sessions(id) on delete cascade;
create index credit_events_live_session on public.credit_events(live_session_id) where live_session_id is not null;
alter table public.live_voice_credit_price enable row level security;
alter table public.live_voice_credit_sessions enable row level security;
revoke all on public.live_voice_credit_price,public.live_voice_credit_sessions from public,anon,authenticated;
grant select,update on public.live_voice_credit_price to service_role;
grant select,insert,update on public.live_voice_credit_sessions to service_role;

create function public.live_voice_credit_quote()
returns bigint language sql security invoker set search_path='' as $$
 select greatest(2,ceil(max_session_usd * usd_uzs * 4))::bigint
 from public.live_voice_credit_price where singleton and enabled
$$;

create function public.live_voice_credit_begin(p_user uuid,p_session uuid,p_hash text)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare
 q public.live_voice_credit_sessions%rowtype;
 s public.live_voice_sessions%rowtype;
 price public.live_voice_credit_price%rowtype;
 lot record;
 n timestamptz;
 cap bigint;
 remaining_need bigint;
 amount bigint;
 allocations jsonb := '[]';
begin
 if p_hash is null or p_hash !~ '^[a-f0-9]{64}$' then return jsonb_build_object('state','invalid'); end if;
 perform pg_advisory_xact_lock(hashtextextended(p_user::text,2));
 n:=clock_timestamp();
 select * into q from public.live_voice_credit_sessions where id=p_session;
 if found then
  if q.user_id<>p_user or q.ticket_hash<>p_hash then return jsonb_build_object('state','invalid'); end if;
  if q.state='reserved' and q.connect_before>n then
   return jsonb_build_object('state','reserved','expires_at',q.expires_at,'reserved',q.reserved);
  end if;
  return jsonb_build_object('state','expired');
 end if;
 select * into price from public.live_voice_credit_price where singleton and enabled for share;
 if not found then return jsonb_build_object('state','unavailable'); end if;
 cap := greatest(2,ceil(price.max_session_usd * price.usd_uzs * 4));
 select * into s from public.live_voice_sessions where id=p_session and user_id=p_user for update;
 if not found or s.state<>'pending' or s.lease_until<=n then return jsonb_build_object('state','expired'); end if;
 perform public.stage2_weekly(p_user);
 if (select coalesce(sum(remaining),0) from public.credit_lots
     where user_id=p_user and starts_at<=n and (expires_at is null or expires_at>n)) < cap then
  return jsonb_build_object('state','insufficient');
 end if;
 remaining_need := cap;
 for lot in select id,remaining from public.credit_lots where user_id=p_user and starts_at<=n
  and remaining>0 and (expires_at is null or expires_at>n)
  order by case kind when 'weekly' then 0 when 'subscription' then 1 else 2 end,expires_at nulls last,id for update loop
  amount := least(lot.remaining,remaining_need);
  update public.credit_lots set remaining=remaining-amount where id=lot.id;
  allocations := allocations || jsonb_build_array(jsonb_build_object('lot',lot.id,'amount',amount));
  remaining_need := remaining_need-amount;
  exit when remaining_need=0;
 end loop;
 if remaining_need<>0 then raise exception 'insufficient_credits'; end if;
 insert into public.live_voice_credit_sessions(id,user_id,ticket_hash,state,connect_before,expires_at,price,reserved,allocations)
 values(p_session,p_user,p_hash,'reserved',n+interval '35 seconds',n+interval '120 seconds',to_jsonb(price),cap,allocations)
 returning * into q;
 update public.live_voice_sessions set state='ready',grant_data=null,lease_until=q.expires_at,updated_at=n where id=p_session;
 insert into public.credit_events(user_id,live_session_id,kind,amount) values(p_user,p_session,'reserve',-cap);
 return jsonb_build_object('state','reserved','expires_at',q.expires_at,'reserved',cap);
end $$;

-- The relay claims a ticket once and obtains the same global provider-budget permit as text requests.
create function public.live_voice_credit_claim(p_session uuid,p_hash text)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare
 q public.live_voice_credit_sessions%rowtype;
 b public.ai_budget_policy%rowtype;
 lang text;
 day_used numeric;
 month_used numeric;
 amount numeric;
 n timestamptz;
begin
 select * into q from public.live_voice_credit_sessions where id=p_session for update;
 n:=clock_timestamp();
 if not found or q.ticket_hash is distinct from p_hash or q.state<>'reserved' or q.connect_before<=n then
  return jsonb_build_object('state','invalid');
 end if;
 if not exists(select 1 from public.live_voice_credit_price where singleton and enabled) or not exists(
  select 1 from public.live_voice_notice_ack where user_id=q.user_id and notice_version='public_voice_v1'
 ) then return jsonb_build_object('state','invalid'); end if;
 select s.lang into lang from public.live_voice_sessions s
 where s.id=p_session and s.user_id=q.user_id and s.state='ready' and s.lease_until>n;
 if not found then return jsonb_build_object('state','invalid'); end if;
 amount := (q.price->>'max_session_usd')::numeric;
 select * into b from public.ai_budget_policy where singleton for update;
 if not found then return jsonb_build_object('state','budget'); end if;
 if q.connect_before<=clock_timestamp() then return jsonb_build_object('state','invalid'); end if;
 select coalesce(sum(amount_usd),0) into day_used from public.ai_budget_permits
 where amount_usd>0 and created_at>=date_trunc('day',n at time zone 'UTC') at time zone 'UTC';
 select coalesce(sum(amount_usd),0) into month_used from public.ai_budget_permits
 where amount_usd>0 and created_at>=date_trunc('month',n at time zone 'UTC') at time zone 'UTC';
 if day_used+amount>b.daily_usd or month_used+amount>b.monthly_usd then
  return jsonb_build_object('state','budget');
 end if;
 insert into public.ai_budget_permits(request_id,attempt,provider,amount_usd,created_at)
 values(p_session,1,'gemini',amount,n);
 update public.live_voice_credit_sessions set state='active' where id=p_session;
 update public.live_voice_sessions set state='active',updated_at=n where id=p_session;
 return jsonb_build_object('state','active','lang',lang,'expires_at',q.expires_at);
end $$;

-- Only the relay posts complete provider turns. Sequence numbers make retries idempotent.
create function public.live_voice_credit_turn(p_session uuid,p_seq integer,p_tokens integer[])
returns jsonb language plpgsql security invoker set search_path='' as $$
declare q public.live_voice_credit_sessions%rowtype; used numeric;
begin
 if p_seq is null or p_seq<1 or cardinality(p_tokens) is distinct from 6
  or array_lower(p_tokens,1) is distinct from 1
  or exists(select 1 from unnest(p_tokens) t where t is null or t not between 0 and 1000000) then
  return jsonb_build_object('state','invalid');
 end if;
 select * into q from public.live_voice_credit_sessions where id=p_session for update;
 if not found or q.state<>'active' or q.expires_at+interval '10 seconds'<=clock_timestamp() then
  return jsonb_build_object('state','invalid');
 end if;
 used:=q.used_usd;
 if p_seq=q.turn_count+1 then
  used:=used+(
   p_tokens[1]*(q.price->>'text_in')::numeric + p_tokens[2]*(q.price->>'audio_in')::numeric
   + p_tokens[3]*(q.price->>'text_cached')::numeric + p_tokens[4]*(q.price->>'audio_cached')::numeric
   + p_tokens[5]*(q.price->>'text_out')::numeric + p_tokens[6]*(q.price->>'audio_out')::numeric
  )/1000000;
  update public.live_voice_credit_sessions set used_usd=used,turn_count=p_seq where id=p_session;
 elsif p_seq>q.turn_count then return jsonb_build_object('state','invalid');
 end if;
 return jsonb_build_object('state','recorded','limit_reached',used>=(q.price->>'max_session_usd')::numeric);
end $$;

-- An owner can cancel an unused reservation. Once claimed, only the relay or expiry can settle.
create function public.live_voice_credit_close(p_session uuid,p_owner uuid default null)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare
 q public.live_voice_credit_sessions%rowtype;
 owner_id uuid;
 charge bigint;
 due bigint;
 item jsonb;
 amount bigint;
 refund bigint;
 total_refund bigint:=0;
begin
 select user_id into owner_id from public.live_voice_credit_sessions where id=p_session
 and (p_owner is null or user_id=p_owner);
 if not found then return null; end if;
 perform pg_advisory_xact_lock(hashtextextended(owner_id::text,2));
 select * into q from public.live_voice_credit_sessions where id=p_session for update;
 if not found then return null; end if;
 if q.state='settled' then return jsonb_build_object('state','settled','charged',q.charged); end if;
 if p_owner is not null and q.state='active' then return jsonb_build_object('state','active'); end if;
 charge := case when q.turn_count=0 then 0
  else least(q.reserved,greatest(2,ceil(q.used_usd*(q.price->>'usd_uzs')::numeric*4)::bigint)) end;
 due := charge;
 for item in select value from jsonb_array_elements(q.allocations) loop
  amount := least(due,(item->>'amount')::bigint);
  due := due-amount;
  refund := (item->>'amount')::bigint-amount;
  if refund>0 then
   update public.credit_lots set remaining=remaining+refund where id=(item->>'lot')::uuid and user_id=owner_id;
   total_refund := total_refund+refund;
  end if;
 end loop;
 if total_refund>0 then
  insert into public.credit_events(user_id,live_session_id,kind,amount) values(owner_id,p_session,'refund',total_refund);
 end if;
 insert into public.credit_events(user_id,live_session_id,kind,amount) values(owner_id,p_session,'charge',-charge);
 update public.live_voice_credit_sessions set state='settled',charged=charge,ticket_hash='',settled_at=clock_timestamp() where id=p_session;
 update public.live_voice_sessions set state='closed',grant_data=null,updated_at=clock_timestamp(),lease_until=clock_timestamp() where id=p_session;
 return jsonb_build_object('state','settled','charged',charge);
end $$;

create function public.live_voice_credit_sweep()
returns integer language plpgsql security invoker set search_path='' as $$
declare s record; closed integer:=0;
begin
 for s in select id,state,user_id from public.live_voice_credit_sessions where
  (state='reserved' and connect_before<=clock_timestamp()) or (state='active' and expires_at+interval '15 seconds'<=clock_timestamp())
  order by expires_at,id limit 50 loop
  if public.live_voice_credit_close(s.id,case when s.state='reserved' then s.user_id else null end)->>'state'='settled' then
   closed:=closed+1;
  end if;
 end loop;
 return closed;
end $$;

-- The direct Google connection does not report usage to Yuristim.
-- Charge two product credits once a usable grant is saved, in the same transaction.
create function public.live_voice_ready_fixed_credit_v1(p_user uuid,p_session uuid,p_grant jsonb)
returns text language plpgsql security invoker set search_path='' as $$
declare
 n timestamptz;
 lot record;
 amount bigint;
 remaining_need bigint := 2;
 allocations jsonb := '[]';
begin
 perform pg_advisory_xact_lock(hashtextextended(p_user::text,2));
 n:=clock_timestamp();
 if exists(select 1 from public.live_voice_credit_sessions
   where id=p_session and user_id=p_user and state='settled' and price->>'kind'='fixed_grant') then
  return case when exists(select 1 from public.live_voice_sessions where id=p_session and user_id=p_user
     and state='ready' and grant_data=p_grant and (grant_data->>'connect_before')::timestamptz>n)
   then 'ready' else 'expired' end;
 end if;
 if not exists(select 1 from public.live_voice_sessions where id=p_session and user_id=p_user and state='pending' and lease_until>n)
  or not exists(select 1 from public.live_voice_notice_ack where user_id=p_user and notice_version='public_voice_v1') then
  return 'expired';
 end if;
 perform public.stage2_weekly(p_user);
 if (select coalesce(sum(remaining),0) from public.credit_lots
   where user_id=p_user and starts_at<=n and (expires_at is null or expires_at>n))<2 then
  return 'insufficient';
 end if;
 if (p_grant->>'connect_before')::timestamptz is null or (p_grant->>'connect_before')::timestamptz<=n
  or not public.live_voice_ready_v1(p_user,p_session,p_grant) then
  return 'expired';
 end if;
 for lot in select id,remaining from public.credit_lots where user_id=p_user and starts_at<=n
  and remaining>0 and (expires_at is null or expires_at>n)
  order by case kind when 'weekly' then 0 when 'subscription' then 1 else 2 end,expires_at nulls last,id for update loop
  amount:=least(lot.remaining,remaining_need);
  update public.credit_lots set remaining=remaining-amount where id=lot.id;
  allocations:=allocations||jsonb_build_array(jsonb_build_object('lot',lot.id,'amount',amount));
  remaining_need:=remaining_need-amount;
  exit when remaining_need=0;
 end loop;
 if remaining_need<>0 then raise exception 'insufficient_credits'; end if;
 insert into public.live_voice_credit_sessions(id,user_id,ticket_hash,state,connect_before,expires_at,price,reserved,allocations,charged,settled_at)
 values(p_session,p_user,'','settled',(p_grant->>'connect_before')::timestamptz,(p_grant->>'expires_at')::timestamptz,
  '{"kind":"fixed_grant"}',2,allocations,2,n);
 insert into public.credit_events(user_id,live_session_id,kind,amount)
 values(p_user,p_session,'reserve',-2),(p_user,p_session,'charge',-2);
 return 'ready';
end $$;

revoke all on function public.live_voice_credit_quote(),public.live_voice_credit_begin(uuid,uuid,text),
 public.live_voice_credit_claim(uuid,text),public.live_voice_credit_turn(uuid,integer,integer[]),
 public.live_voice_credit_close(uuid,uuid),public.live_voice_credit_sweep(),public.live_voice_ready_fixed_credit_v1(uuid,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.live_voice_credit_quote(),public.live_voice_credit_begin(uuid,uuid,text),
 public.live_voice_credit_claim(uuid,text),public.live_voice_credit_turn(uuid,integer,integer[]),
 public.live_voice_credit_close(uuid,uuid),public.live_voice_credit_sweep(),public.live_voice_ready_fixed_credit_v1(uuid,uuid,jsonb) to service_role;

-- The standalone test fixture has no pg_cron extension.
do $$
begin
 if exists(select 1 from pg_extension where extname='pg_cron') then
  perform cron.schedule('yuristim-live-credit-sweep-v1','* * * * *','select public.live_voice_credit_sweep()');
 end if;
end $$;
