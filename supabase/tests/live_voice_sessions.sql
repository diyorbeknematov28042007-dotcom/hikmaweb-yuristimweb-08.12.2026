-- Run inside a transaction and roll back. Uses only synthetic users/session rows.
do $$
declare u1 uuid:=gen_random_uuid(); u2 uuid:=gen_random_uuid(); u3 uuid:=gen_random_uuid();
 s1 uuid:=gen_random_uuid(); s2 uuid:=gen_random_uuid(); s3 uuid:=gen_random_uuid(); g jsonb; r jsonb;
begin
 insert into auth.users(id,email) values(u1,'live-test-'||u1||'@example.invalid'),(u2,'live-test-'||u2||'@example.invalid'),(u3,'live-test-'||u3||'@example.invalid');
 if has_table_privilege('authenticated','public.live_voice_sessions','select') or has_table_privilege('anon','public.live_voice_sessions','select') then raise exception 'table is exposed'; end if;
 if has_function_privilege('authenticated','public.live_voice_admit_v1(uuid,uuid,text)','execute') or has_function_privilege('anon','public.live_voice_ready_v1(uuid,uuid,jsonb)','execute') then raise exception 'RPC is exposed'; end if;
 if not (select relrowsecurity from pg_class where oid='public.live_voice_sessions'::regclass) then raise exception 'RLS off'; end if;
 r:=public.live_voice_admit_v1(u1,s1,'uz');if r->>'state'<>'admitted' then raise exception 'first admission failed: %',r->>'state';end if;
 r:=public.live_voice_admit_v1(u1,s1,'uz');if r->>'state'<>'pending' then raise exception 'duplicate pending not deduplicated';end if;
 g:=jsonb_build_object('session_id',s1,'model','gemini-3.8-live','token','auth_tokens/synthetic-test-token','connect_before',clock_timestamp()+interval '30 seconds','expires_at',clock_timestamp()+interval '100 seconds');
 if public.live_voice_ready_v1(u1,s1,'{}'::jsonb) then raise exception 'malformed grant accepted';end if;
 if not public.live_voice_ready_v1(u1,s1,g) then raise exception 'ready transition failed';end if;
 r:=public.live_voice_admit_v1(u1,s1,'uz');if r->'grant'<>g then raise exception 'grant was not replayed';end if;
 r:=public.live_voice_admit_v1(u2,s1,'uz');if r->>'state'<>'invalid' or r?'grant' then raise exception 'other user read grant';end if;
 r:=public.live_voice_admit_v1(u1,gen_random_uuid(),'uz');if r->>'state'<>'busy' then raise exception 'second tab admitted';end if;
 r:=public.live_voice_admit_v1(u2,s2,'uz');if r->>'state'<>'admitted' then raise exception 'second user not admitted';end if;
 r:=public.live_voice_admit_v1(u3,s3,'uz');if r->>'state'<>'full' then raise exception 'global bound exceeded';end if;
 if public.live_voice_update_v1(u2,s1,'closed') then raise exception 'cross-user close';end if;
 if not public.live_voice_update_v1(u1,s1,'active') then raise exception 'setup transition failed';end if;
 if (select grant_data from public.live_voice_sessions where id=s1) is not null then raise exception 'active token not erased';end if;
 if not public.live_voice_update_v1(u1,s1,'closed') then raise exception 'close failed';end if;
 if public.live_voice_update_v1(u1,s1,'active') then raise exception 'late setup reopened closed session';end if;
 r:=public.live_voice_admit_v1(u3,s3,'uz');if r->>'state'<>'admitted' then raise exception 'closed lease did not free capacity';end if;
 if not public.live_voice_update_v1(u2,s2,'failed') then raise exception 'failed lease not released';end if;
 update public.live_voice_sessions set lease_until=clock_timestamp()-interval '1 second' where id=s3;
 r:=public.live_voice_admit_v1(u1,gen_random_uuid(),'uz');if r->>'state'<>'admitted' then raise exception 'expired lease not reclaimed';end if;
 if (select state from public.live_voice_sessions where id=s3)<>'closed' then raise exception 'expired row not closed';end if;
end $$;
select 'live voice lease, RLS, ownership, deduplication, expiry and capacity assertions passed' as result;
