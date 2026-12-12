begin;
do $$declare u uuid:=gen_random_uuid();v uuid:=gen_random_uuid();a uuid:=gen_random_uuid();b uuid:=gen_random_uuid();j uuid:=gen_random_uuid();x jsonb; stamp timestamptz;begin
insert into auth.users(id,email) values(u,'stage514-test-'||u||'@accounts.yuristim.invalid'),(v,'stage514-test-'||v||'@accounts.yuristim.invalid');
insert into public.profiles(id,username,display_name,telegram_id,telegram_linked_at) values(u,'test_'||replace(u::text,'-',''),'Synthetic',900000075000000+floor(random()*1000000)::bigint,now()),(v,'test_'||replace(v::text,'-',''),'Synthetic',900000076000000+floor(random()*1000000)::bigint,now());
insert into auth.sessions(id,user_id,created_at,updated_at) values(a,u,now(),now()),(b,v,now(),now());
if public.stage514_deletion_request(u,a,'status')->>'state'<>'none' then raise exception 'initial status';end if;
begin perform public.stage514_deletion_request(u,b,'request');raise exception 'foreign session accepted';exception when raise_exception then if sqlerrm<>'session_expired' then raise;end if;end;
perform public.stage2_begin(u,j,null,'chat','web','gemini','test',100,'Synthetic',false);
if public.stage514_deletion_request(u,a,'request')->>'state'<>'active_work' then raise exception 'active request allowed';end if;
perform public.stage2_finish(u,j,'failed',0,null,null,null,1,null,'synthetic');
x:=public.stage514_deletion_request(u,a,'request');if x->>'state'<>'requested' or x->>'permanent_deletion_enabled'<>'false' then raise exception 'request';end if;
stamp:=(x->>'requested_at')::timestamptz;
x:=public.stage514_deletion_request(u,a,'request');if (x->>'requested_at')::timestamptz<>stamp then raise exception 'duplicate';end if;
if public.stage514_deletion_request(v,b,'status')->>'state'<>'none' then raise exception 'other owner';end if;
if public.stage514_deletion_request(u,a,'withdraw')->>'state'<>'withdrawn' then raise exception 'withdraw';end if;
if not exists(select 1 from auth.users where id=u) or not exists(select 1 from public.profiles where id=u) or not exists(select 1 from public.ai_requests where id=j) then raise exception 'unexpected deletion';end if;
if public.stage514_deletion_request(u,a,'request')->>'state'<>'requested' then raise exception 'renew';end if;
if has_function_privilege('authenticated','public.stage514_deletion_request(uuid,uuid,text)','EXECUTE') or has_table_privilege('anon','public.account_deletion_requests','SELECT') then raise exception 'grants';end if;
end$$;rollback;select 'Deletion review: owner/session isolation, active-work gate, idempotency, withdrawal, renewal and no erasure passed' as result;