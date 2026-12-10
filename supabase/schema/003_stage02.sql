
create table public.ai_modes (
 mode text primary key check(mode in ('chat','work')),
 provider text not null check(provider in ('gemini','openai')),
 model text, enabled boolean not null default false,
 input_usd_per_million numeric(18,8) check(input_usd_per_million>0),
 output_usd_per_million numeric(18,8) check(output_usd_per_million>0),
 usd_uzs numeric(18,6) check(usd_uzs>0),
 max_output_tokens integer not null default 2048 check(max_output_tokens between 128 and 32768),
 max_input_tokens integer not null default 12000 check(max_input_tokens between 256 and 1000000),
 system_prompt text not null default '',
 check(not enabled or (model is not null and input_usd_per_million is not null and output_usd_per_million is not null and usd_uzs is not null)),
 check((mode='chat' and provider='gemini') or (mode='work' and provider='openai'))
);
insert into public.ai_modes(mode,provider) values ('chat','gemini'),('work','openai');
create table public.ai_conversations (
 id uuid primary key default gen_random_uuid(), user_id uuid not null references public.profiles(id) on delete cascade,
 title text not null default '', created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index ai_conversations_owner on public.ai_conversations(user_id,updated_at desc);
create table public.ai_messages (
 id bigint generated always as identity primary key, conversation_id uuid not null references public.ai_conversations(id) on delete cascade,
 role text not null check(role in ('user','assistant')), content text not null check(char_length(content)<=120000),
 mode text not null check(mode in ('chat','work')), created_at timestamptz not null default now(),
 request_id uuid not null, unique(request_id,role)
);
create index ai_messages_thread on public.ai_messages(conversation_id,id);
create table public.credit_lots (
 id uuid primary key default gen_random_uuid(), user_id uuid not null references public.profiles(id) on delete cascade,
 kind text not null check(kind in ('weekly','subscription','purchase')), grant_key text not null,
 granted bigint not null check(granted>0), remaining bigint not null check(remaining>=0 and remaining<=granted),
 expires_at timestamptz, created_at timestamptz not null default now(),
 unique(user_id,grant_key), check((kind='purchase') or expires_at is not null)
);
create index credit_lots_owner on public.credit_lots(user_id,expires_at);
create table public.ai_requests (
 id uuid primary key, user_id uuid not null references public.profiles(id) on delete cascade,
 conversation_id uuid not null references public.ai_conversations(id) on delete cascade,
 mode text not null check(mode in ('chat','work')), platform text not null check(platform in ('web','mini','bot')),
 provider text not null, model text not null, reserved bigint not null check(reserved>0),
 allocations jsonb not null, status text not null default 'running' check(status in ('running','completed','failed','cancelled','review')),
 charged bigint check(charged>=0), actual_credits bigint check(actual_credits>=0), input_tokens bigint, output_tokens bigint,
 cost_usd numeric(24,12), latency_ms integer, error_code text, created_at timestamptz not null default now(), finished_at timestamptz
);
create unique index ai_one_running_per_user on public.ai_requests(user_id) where status='running';
create index ai_requests_user on public.ai_requests(user_id,created_at desc);
create table public.credit_events (
 id bigint generated always as identity primary key, user_id uuid not null references public.profiles(id) on delete cascade,
 request_id uuid references public.ai_requests(id) on delete cascade,
 kind text not null check(kind in ('grant','reserve','refund','charge')), amount bigint not null,
 created_at timestamptz not null default now()
);
create index credit_events_owner on public.credit_events(user_id,created_at desc);
create table public.bot_threads (
 user_id uuid primary key references public.profiles(id) on delete cascade,
 conversation_id uuid not null references public.ai_conversations(id) on delete cascade
);
create table public.bot_updates (
 update_id bigint primary key, user_id uuid not null references public.profiles(id) on delete cascade,
 created_at timestamptz not null default now()
);
do $$declare t text; begin
 foreach t in array array['ai_modes','ai_conversations','ai_messages','credit_lots','ai_requests','credit_events','bot_threads','bot_updates'] loop
 execute format('alter table public.%I enable row level security',t);
 execute format('revoke all on public.%I from public, anon, authenticated',t);
 execute format('grant select,insert,update,delete on public.%I to service_role',t);
 end loop;
end$$;
grant usage,select on sequence public.ai_messages_id_seq,public.credit_events_id_seq to service_role;
create function public.stage2_weekly(p_user uuid) returns void language plpgsql security invoker set search_path='' as $$
declare start_at timestamp; finish_at timestamptz; inserted uuid;
begin
 if not exists(select 1 from public.profiles where id=p_user and onboarding_completed) then raise exception 'profile_incomplete'; end if;
 start_at:=date_trunc('week',now() at time zone 'Asia/Tashkent');
 finish_at:=(start_at+interval '7 days') at time zone 'Asia/Tashkent';
 insert into public.credit_lots(user_id,kind,grant_key,granted,remaining,expires_at)
 values(p_user,'weekly','weekly:'||to_char(start_at,'YYYY-MM-DD'),2000,2000,finish_at)
 on conflict(user_id,grant_key) do nothing returning id into inserted;
 if inserted is not null then insert into public.credit_events(user_id,kind,amount) values(p_user,'grant',2000); end if;
end$$;
create function public.stage2_balance(p_user uuid) returns bigint language plpgsql security invoker set search_path='' as $$
declare n bigint; begin
 perform pg_advisory_xact_lock(hashtextextended(p_user::text,2));
 perform public.stage2_weekly(p_user);
 select coalesce(sum(remaining),0) into n from public.credit_lots where user_id=p_user and (expires_at is null or expires_at>now());
 return n;
end$$;
create function public.stage2_begin(p_user uuid,p_request uuid,p_thread uuid,p_mode text,p_platform text,p_provider text,p_model text,p_reserve bigint,p_text text,p_regenerate boolean default false) returns uuid language plpgsql security invoker set search_path='' as $$
declare lot record; remaining_need bigint:=p_reserve; take bigint; alloc jsonb:='[]'; thread uuid:=p_thread; last_role text; last_content text;
begin
 if p_reserve<=0 or p_reserve>100000000 or p_text is null or char_length(p_text)>12000 or (p_platform='bot' and p_mode<>'chat') then raise exception 'invalid_request'; end if;
 perform pg_advisory_xact_lock(hashtextextended(p_user::text,2));
 perform public.stage2_weekly(p_user);
 if exists(select 1 from public.ai_requests where id=p_request) then raise exception 'duplicate_request'; end if;
 if exists(select 1 from public.ai_requests where user_id=p_user and status='running') then raise exception 'request_in_progress'; end if;
 if thread is null then
  if p_regenerate then raise exception 'invalid_request'; end if;
  insert into public.ai_conversations(user_id,title) values(p_user,left(p_text,100)) returning id into thread;
 elsif not exists(select 1 from public.ai_conversations where id=thread and user_id=p_user) then raise exception 'thread_not_found'; end if;
 if p_regenerate then
  select content into last_content from public.ai_messages where conversation_id=thread and role='user' order by id desc limit 1;
  if last_content is distinct from p_text then raise exception 'invalid_regeneration'; end if;
 end if;
 for lot in select * from public.credit_lots where user_id=p_user and remaining>0 and (expires_at is null or expires_at>now()) order by case kind when 'weekly' then 0 when 'subscription' then 1 else 2 end,expires_at nulls last,id for update loop
  take:=least(remaining_need,lot.remaining);
  update public.credit_lots set remaining=remaining-take where id=lot.id;
  alloc:=alloc||jsonb_build_array(jsonb_build_object('lot',lot.id,'amount',take));
  remaining_need:=remaining_need-take;
  exit when remaining_need=0;
 end loop;
 if remaining_need>0 then raise exception 'insufficient_credits'; end if;
 insert into public.ai_requests(id,user_id,conversation_id,mode,platform,provider,model,reserved,allocations) values(p_request,p_user,thread,p_mode,p_platform,p_provider,p_model,p_reserve,alloc);
 insert into public.credit_events(user_id,request_id,kind,amount) values(p_user,p_request,'reserve',-p_reserve);
 if not p_regenerate then insert into public.ai_messages(conversation_id,role,content,mode,request_id) values(thread,'user',p_text,p_mode,p_request); end if;
 update public.ai_conversations set updated_at=now() where id=thread;
 return thread;
end$$;
create function public.stage2_finish(p_user uuid,p_request uuid,p_status text,p_actual bigint,p_input bigint,p_output bigint,p_usd numeric,p_latency integer,p_text text,p_error text) returns bigint language plpgsql security invoker set search_path='' as $$
declare req public.ai_requests%rowtype; item jsonb; due bigint; use_amount bigint; refund bigint; total_refund bigint:=0; charge bigint;
begin
 perform pg_advisory_xact_lock(hashtextextended(p_user::text,2));
 select * into req from public.ai_requests where id=p_request and user_id=p_user for update;
 if not found then raise exception 'request_not_found'; end if;
 if req.status<>'running' then return coalesce(req.charged,0); end if;
 if p_status not in ('completed','failed','cancelled','review') or p_actual<0 then raise exception 'invalid_settlement'; end if;
 if p_status='review' then
  update public.ai_requests set status='review',error_code=p_error,latency_ms=p_latency,finished_at=now() where id=p_request;
  return 0;
 end if;
 charge:=case when p_status='failed' then 0 else least(coalesce(p_actual,0),req.reserved) end;
 due:=charge;
 for item in select value from jsonb_array_elements(req.allocations) loop
  use_amount:=least(due,(item->>'amount')::bigint);due:=due-use_amount;
  refund:=(item->>'amount')::bigint-use_amount;
  update public.credit_lots set remaining=remaining+refund where id=(item->>'lot')::uuid and user_id=p_user;
  total_refund:=total_refund+refund;
 end loop;
 if total_refund>0 then insert into public.credit_events(user_id,request_id,kind,amount) values(p_user,p_request,'refund',total_refund); end if;
 insert into public.credit_events(user_id,request_id,kind,amount) values(p_user,p_request,'charge',-charge);
 update public.ai_requests set status=p_status,charged=charge,actual_credits=p_actual,input_tokens=p_input,output_tokens=p_output,cost_usd=p_usd,latency_ms=p_latency,error_code=p_error,finished_at=now() where id=p_request;
 if p_status in ('completed','cancelled') and char_length(coalesce(p_text,''))>0 then
  insert into public.ai_messages(conversation_id,role,content,mode,request_id) values(req.conversation_id,'assistant',left(p_text,120000),req.mode,p_request);
 end if;
 update public.ai_conversations set updated_at=now() where id=req.conversation_id;
 return charge;
end$$;
revoke all on function public.stage2_weekly(uuid),public.stage2_balance(uuid),public.stage2_begin(uuid,uuid,uuid,text,text,text,text,bigint,text,boolean),public.stage2_finish(uuid,uuid,text,bigint,bigint,bigint,numeric,integer,text,text) from public,anon,authenticated;
grant execute on function public.stage2_weekly(uuid),public.stage2_balance(uuid),public.stage2_begin(uuid,uuid,uuid,text,text,text,text,bigint,text,boolean),public.stage2_finish(uuid,uuid,text,bigint,bigint,bigint,numeric,integer,text,text) to service_role;
