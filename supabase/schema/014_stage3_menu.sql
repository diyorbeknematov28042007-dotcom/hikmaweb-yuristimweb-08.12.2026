
alter table public.ai_conversations add column pinned_at timestamptz, add column archived_at timestamptz, add column deleted_at timestamptz;
create index ai_conversations_stage3 on public.ai_conversations(user_id,updated_at desc) where deleted_at is null;
create table public.campus_progress (
 user_id uuid not null references public.profiles(id) on delete cascade,
 bank text not null check(bank='jpk-midterm-v1'),
 question_id integer not null check(question_id between 1 and 100),
 mark text not null check(mark in ('known','review')),
 updated_at timestamptz not null default now(),
 primary key(user_id,bank,question_id)
);
alter table public.campus_progress enable row level security;
revoke all on public.campus_progress from public,anon,authenticated;
grant select,insert,update,delete on public.campus_progress to service_role;
create function public.stage3_list(p_user uuid,p_query text default '',p_archived boolean default false,p_offset integer default 0) returns jsonb language sql security invoker set search_path='' as $$
 select coalesce(jsonb_agg(to_jsonb(q)),'[]'::jsonb) from (
 select c.id,c.title,c.updated_at,c.pinned_at,c.archived_at from public.ai_conversations c
 where c.user_id=p_user and c.deleted_at is null and (c.archived_at is not null)=p_archived
 and (coalesce(p_query,'')='' or strpos(lower(c.title),lower(left(p_query,120)))>0 or exists(
 select 1 from public.ai_messages m where m.conversation_id=c.id and strpos(lower(m.content),lower(left(p_query,120)))>0))
 order by c.pinned_at desc nulls last,c.updated_at desc,c.id limit 100 offset greatest(0,least(coalesce(p_offset,0),10000))
 ) q
$$;
create function public.stage3_mutate(p_user uuid,p_thread uuid,p_action text,p_title text default null) returns jsonb language plpgsql security invoker set search_path='' as $$
declare c public.ai_conversations%rowtype;
begin
 perform pg_advisory_xact_lock(hashtextextended(p_user::text,2));
 select * into c from public.ai_conversations where id=p_thread and user_id=p_user and deleted_at is null for update;
 if not found then raise exception 'thread_not_found';end if;
 if exists(select 1 from public.ai_requests where conversation_id=p_thread and status='running') then raise exception 'request_in_progress';end if;
 if p_action='rename' then
  if p_title is null or char_length(trim(p_title)) not between 1 and 100 then raise exception 'invalid_request';end if;
  update public.ai_conversations set title=trim(p_title) where id=p_thread;
 elsif p_action='pin' then update public.ai_conversations set pinned_at=now() where id=p_thread and archived_at is null;
 elsif p_action='unpin' then update public.ai_conversations set pinned_at=null where id=p_thread;
 elsif p_action='archive' then update public.ai_conversations set archived_at=now(),pinned_at=null where id=p_thread;
 elsif p_action='restore' then update public.ai_conversations set archived_at=null where id=p_thread;
 elsif p_action='delete' then update public.ai_conversations set deleted_at=now(),pinned_at=null where id=p_thread;
 else raise exception 'invalid_request';end if;
 if p_action in ('archive','delete') then delete from public.bot_threads where user_id=p_user and conversation_id=p_thread;end if;
 return jsonb_build_object('ok',true);
end$$;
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
 elsif not exists(select 1 from public.ai_conversations where id=thread and user_id=p_user and deleted_at is null and archived_at is null) then raise exception 'thread_not_found'; end if;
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
revoke all on function public.stage3_list(uuid,text,boolean,integer),public.stage3_mutate(uuid,uuid,text,text),public.stage2_begin(uuid,uuid,uuid,text,text,text,text,bigint,text,boolean) from public,anon,authenticated;
grant execute on function public.stage3_list(uuid,text,boolean,integer),public.stage3_mutate(uuid,uuid,text,text),public.stage2_begin(uuid,uuid,uuid,text,text,text,text,bigint,text,boolean) to service_role;
