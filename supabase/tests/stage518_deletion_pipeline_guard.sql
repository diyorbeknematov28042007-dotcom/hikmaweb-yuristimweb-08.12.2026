begin;set local lock_timeout='2s';set local statement_timeout='15s';
do $$declare u uuid:=gen_random_uuid();v uuid:=gen_random_uuid();sid uuid:=gen_random_uuid();j uuid:=gen_random_uuid();d jsonb;
begin
insert into auth.users(id,email) values(u,'stage518-'||u||'@accounts.yuristim.invalid'),(v,'stage518-'||v||'@accounts.yuristim.invalid');
insert into public.profiles(id,username,display_name,telegram_id,telegram_linked_at) values(u,'test_'||replace(u::text,'-',''),'Synthetic',900000097000000+floor(random()*1000000)::bigint,now()),(v,'test_'||replace(v::text,'-',''),'Synthetic',900000098000000+floor(random()*1000000)::bigint,now());
insert into auth.sessions(id,user_id,created_at,updated_at) values(sid,u,now(),now());
insert into public.work_runs(id,user_id,session_id,lang,question) values(j,u,sid,'uz','Synthetic');
insert into public.work_steps(run_id,ordinal,kind) values(j,1,'outline');
d:=public.stage58_deletion_preflight(u);
if d->>'active_work'<>'true' or d->>'work_runs'<>'1' or d->>'work_steps'<>'1' or d->>'enabled'<>'false' then raise exception 'pipeline guard';end if;
if public.stage514_deletion_request(u,sid,'request')->>'state'<>'active_work' then raise exception 'deletion admitted';end if;
d:=public.stage58_deletion_preflight(v);
if d->>'work_runs'<>'0' or d->>'active_work'<>'false' then raise exception 'foreign work';end if;
if not public.stage517_work_cancel(u,j) then raise exception 'cancel';end if;
if public.stage514_deletion_request(u,sid,'request')->>'state'<>'requested' then raise exception 'review after stop';end if;
if not exists(select 1 from auth.users where id=u) then raise exception 'erasure happened';end if;
end$$;rollback;select 'Work-aware deletion review isolation and no-erasure test passed' as result;