alter table public.ai_modes add column free_preview boolean not null default false;
alter table public.ai_modes add constraint ai_modes_free_preview_scope check(not free_preview or (mode='chat' and provider='gemini'));
alter table public.ai_modes drop constraint ai_modes_check;
alter table public.ai_modes add constraint ai_modes_enabled_pricing check(not enabled or (model is not null and (free_preview or (input_usd_per_million is not null and output_usd_per_million is not null and usd_uzs is not null))));
alter table public.ai_modes drop constraint ai_modes_enabled_cache_price;
alter table public.ai_modes add constraint ai_modes_enabled_cache_price check(not enabled or free_preview or cached_input_usd_per_million is not null);
alter table public.ai_requests drop constraint ai_requests_reserved_check;
alter table public.ai_requests add constraint ai_requests_reserved_check check(reserved>=0 and (reserved>0 or (mode='chat' and provider='gemini')));
CREATE OR REPLACE FUNCTION public.stage2_begin(p_user uuid, p_request uuid, p_thread uuid, p_mode text, p_platform text, p_provider text, p_model text, p_reserve bigint, p_text text, p_regenerate boolean DEFAULT false)
 RETURNS uuid
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare lot record; remaining_need bigint:=p_reserve; take bigint; alloc jsonb:='[]'; thread uuid:=p_thread; last_role text; last_content text;
begin
 if p_reserve is null or p_reserve<0 or p_reserve>100000000 or p_text is null or char_length(p_text)>(case when p_mode='work' then 100000 else 12000 end) or char_length(trim(p_text))=0 or (p_platform='bot' and p_mode<>'chat') then raise exception 'invalid_request'; end if;
 if p_reserve=0 and not exists(select 1 from public.ai_modes where mode=p_mode and provider=p_provider and model=p_model and enabled and free_preview) then raise exception 'invalid_request'; end if;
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
 if p_reserve>0 then
 for lot in select * from public.credit_lots where user_id=p_user and remaining>0 and (expires_at is null or expires_at>now()) order by case kind when 'weekly' then 0 when 'subscription' then 1 else 2 end,expires_at nulls last,id for update loop
  take:=least(remaining_need,lot.remaining);
  update public.credit_lots set remaining=remaining-take where id=lot.id;
  alloc:=alloc||jsonb_build_array(jsonb_build_object('lot',lot.id,'amount',take));
  remaining_need:=remaining_need-take;
  exit when remaining_need=0;
 end loop;
 end if;
 if remaining_need>0 then raise exception 'insufficient_credits'; end if;
 insert into public.ai_requests(id,user_id,conversation_id,mode,platform,provider,model,reserved,allocations) values(p_request,p_user,thread,p_mode,p_platform,p_provider,p_model,p_reserve,alloc);
 if p_reserve>0 then insert into public.credit_events(user_id,request_id,kind,amount) values(p_user,p_request,'reserve',-p_reserve); end if;
 if not p_regenerate then insert into public.ai_messages(conversation_id,role,content,mode,request_id) values(thread,'user',p_text,p_mode,p_request); end if;
 update public.ai_conversations set updated_at=now() where id=thread;
 return thread;
end$function$;
create or replace function public.stage21_status(p_user uuid) returns jsonb language plpgsql security invoker set search_path='' as $$
declare balance bigint; pro boolean; modes jsonb;
begin
 perform public.stage2_recover_stale(p_user);
 balance:=public.stage2_balance(p_user);
 pro:=public.stage2_subscription_active(p_user);
 select coalesce(jsonb_agg(jsonb_build_object('mode',m.mode,'provider',m.provider,'model',m.model,'enabled',m.enabled and c.enabled,'free_preview',m.free_preview)),'[]'::jsonb) into modes
 from public.ai_modes m join public.ai_capacity c on c.provider=m.provider;
 return jsonb_build_object('balance',balance,'pro',pro,'modes',modes);
end$$;
revoke all on function public.stage2_begin(uuid,uuid,uuid,text,text,text,text,bigint,text,boolean),public.stage21_status(uuid) from public,anon,authenticated;
grant execute on function public.stage2_begin(uuid,uuid,uuid,text,text,text,text,bigint,text,boolean),public.stage21_status(uuid) to service_role;
