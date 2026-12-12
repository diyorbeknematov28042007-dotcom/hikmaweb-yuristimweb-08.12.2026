-- Isolated database only, after post-deploy SQL 039 and 040. Always rollback.
begin;
do $$
declare u uuid:=gen_random_uuid();sid uuid:=gen_random_uuid();a uuid:=gen_random_uuid();b uuid:=gen_random_uuid();c uuid:=gen_random_uuid();d uuid:=gen_random_uuid();t uuid;tg bigint:=900000090000000+floor(random()*1000000)::bigint;up bigint:=800000090000000+floor(random()*1000000)::bigint;
begin
 if exists(select 1 from public.bot_jobs where state in ('queued','running','interrupted')) or exists(select 1 from public.workspace_jobs where state in ('queued','running','interrupted')) then raise exception 'Use a clean isolated restore or synthetic database';end if;
 insert into auth.users(id,email) values(u,'stage516-synthetic-'||u||'@accounts.yuristim.invalid');
 insert into public.profiles(id,username,display_name,telegram_id,telegram_linked_at) values(u,'test_'||replace(u::text,'-',''),'Synthetic',tg,now());
 insert into auth.sessions(id,user_id,created_at,updated_at) values(sid,u,now(),now());
 t:=public.stage2_begin(u,a,null,'chat','web','gemini','test',100,'Synthetic',false);
 perform public.stage2_finish(u,a,'completed',0,10,10,0,1,'Synthetic answer',null);
 insert into public.workspace_jobs(id,user_id,session_id,mode,platform,lang,state,lease_until,question) values(a,u,sid,'chat','web','uz','running',now()-interval '1 minute','Synthetic');
 perform public.stage511_sweep();
 if not exists(select 1 from public.workspace_jobs where id=a and state='completed' and question is null and conversation_id=t) then raise exception 'workspace completion reconciliation';end if;
 t:=public.stage2_begin(u,b,null,'chat','bot','gemini','test',100,'Synthetic',false);
 perform public.stage2_finish(u,b,'completed',0,10,10,0,1,'Synthetic answer',null);
 insert into public.bot_jobs(id,update_id,user_id,telegram_id,lang,state,delivery,error_code) values(b,up,u,tg,'uz','interrupted','unknown','execution_unknown');
 perform public.stage56_sweep();
 if not exists(select 1 from public.bot_jobs where id=b and state='completed' and delivery='unknown') then raise exception 'bot delivery must remain unknown';end if;
 t:=public.stage2_begin(u,c,null,'chat','web','gemini','test',100,'Synthetic',false);
 insert into public.workspace_jobs(id,user_id,session_id,mode,platform,lang,state,lease_until,question) values(c,u,sid,'chat','web','uz','running',now()-interval '1 minute','Synthetic');
 perform public.stage511_sweep();
 if not exists(select 1 from public.workspace_jobs where id=c and state='interrupted') then raise exception 'ambiguous execution';end if;
 perform public.stage2_finish(u,c,'completed',0,10,10,0,1,'Synthetic answer',null);
 perform public.stage511_sweep();
 if not exists(select 1 from public.workspace_jobs where id=c and state='completed' and conversation_id=t) then raise exception 'late terminal reconciliation';end if;
 insert into public.workspace_jobs(id,user_id,session_id,mode,platform,lang,state,lease_until,cancel_requested,question) values(d,u,sid,'chat','web','uz','running',now()-interval '1 minute',true,'Synthetic');
 perform public.stage511_sweep();
 if not exists(select 1 from public.workspace_jobs where id=d and state='cancelled' and question is null) then raise exception 'pre-admission cancel reconciliation';end if;
 if public.stage2_balance(u)<>2000 then raise exception 'credit balance';end if;
 if public.stage511_sweep()<>0 or public.stage56_sweep()<>0 then raise exception 'non-idempotent sweep';end if;
end$$;
rollback;
select 'Terminal reconciliation fixture passed' as result;
