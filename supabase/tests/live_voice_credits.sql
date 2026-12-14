do $$
declare
 u uuid:='11111111-1111-4111-8111-111111111111';
 other_user uuid:='22222222-2222-4222-8222-222222222222';
 a uuid:=gen_random_uuid();
 b uuid:=gen_random_uuid();
 c uuid:=gen_random_uuid();
 d uuid:=gen_random_uuid();
 ticket text:=repeat('c',64);
 result jsonb;
begin
 insert into auth.users(id) values(u),(other_user);
 insert into public.profiles(id,onboarding_completed) values(u,true),(other_user,true);
 insert into public.live_voice_notice_ack(user_id,notice_version) values(u,'public_voice_v1');
 if public.live_voice_credit_quote() is not null then raise exception 'Expected disabled default'; end if;
 update public.live_voice_credit_price set enabled=true,usd_uzs=12500,max_session_usd=.002,
  text_in=2,audio_in=4,text_cached=.5,audio_cached=1,text_out=8,audio_out=12;
 if public.live_voice_credit_quote()<>100 then raise exception 'Unexpected credit cap'; end if;

 perform public.live_voice_admit_v1(u,a,'uz');
 if public.live_voice_credit_begin(u,a,ticket,99)->>'state'<>'quote' then raise exception 'Accepted stale quote'; end if;
 if public.live_voice_credit_begin(u,a,ticket,100)->>'state'<>'reserved' then raise exception 'Reserve failed'; end if;
 if public.live_voice_credit_begin(u,a,ticket,100)->>'state'<>'reserved' or public.stage2_balance(u)<>1900 then
  raise exception 'Duplicate or missing reserve';
 end if;
 if public.live_voice_credit_close(a,other_user) is not null then raise exception 'Wrong owner could close'; end if;
 if public.live_voice_credit_claim(a,repeat('a',64))->>'state'<>'invalid' then raise exception 'Wrong ticket could claim';end if;
 if public.live_voice_credit_claim(a,ticket)->>'state'<>'budget' then raise exception 'Zero budget did not block provider';end if;
 update public.ai_budget_policy set daily_usd=.020,monthly_usd=.50;
 if public.live_voice_credit_claim(a,ticket)->>'state'<>'active' then raise exception 'Claim failed';end if;
 if public.live_voice_credit_claim(a,ticket)->>'state'<>'invalid' then raise exception 'Ticket was reusable';end if;
 if public.live_voice_credit_close(a,u)->>'state'<>'active' then raise exception 'Browser closed active relay';end if;
 if public.live_voice_credit_turn(a,2,array[100,100,100,100,100,100])->>'state'<>'invalid' then raise exception 'Accepted a skipped turn'; end if;
 perform public.live_voice_credit_turn(a,1,array[100,100,100,100,100,10]);
 perform public.live_voice_credit_turn(a,1,array[100,100,100,100,100,10]);
 -- (.0002+.0004+.00005+.0001+.0008+.00012) USD × 12500 × 4 → 84 credits.
 result:=public.live_voice_credit_close(a);
 if (result->>'charged')::integer<>84 then raise exception 'Expected 84 charged credits'; end if;
 if public.live_voice_credit_close(a) is distinct from result or public.stage2_balance(u)<>1916
  or (select count(*) from public.credit_events where live_session_id=a)<>3
  or (select sum(balance_delta) from public.credit_events where live_session_id=a)<>-84
  or (select count(*) from public.ai_budget_permits where request_id=a)<>1 then
  raise exception 'Metered settlement, refund or dedupe failed';
 end if;

 perform public.live_voice_admit_v1(u,b,'uz');
 perform public.live_voice_credit_begin(u,b,ticket,100);
 update public.live_voice_credit_sessions set connect_before=now()-interval '1 second' where id=b;
 if public.live_voice_credit_sweep()<>1 then raise exception 'Expiring reservation was not closed';end if;
 if public.stage2_balance(u)<>1916 then raise exception 'Unused reservation was not refunded';end if;

 perform public.live_voice_admit_v1(u,c,'uz');
 perform public.live_voice_credit_begin(u,c,ticket,100);
 perform public.live_voice_credit_claim(c,ticket);
 if (public.live_voice_credit_turn(c,1,array[10000,0,0,0,0,0])->>'limit_reached')::boolean is not true then
  raise exception 'Expected relay cutoff';
 end if;
 update public.live_voice_credit_sessions set expires_at=now()-interval '16 seconds' where id=c;
 if public.live_voice_credit_sweep()<>1 then raise exception 'Expiring relay was not closed'; end if;
 if public.stage2_balance(u)<>1816 then raise exception 'Expired relay exceeded the reserve'; end if;

 update public.credit_lots set remaining=0 where user_id=u;
 perform public.live_voice_admit_v1(u,d,'uz');
 if public.live_voice_credit_begin(u,d,ticket,100)->>'state'<>'insufficient' then raise exception 'Admitted an empty wallet';end if;
 if exists(select 1 from public.live_voice_credit_sessions where id=d) then raise exception 'Logged an unfunded reservation';end if;

 if has_function_privilege('authenticated','public.live_voice_credit_turn(uuid,integer,integer[])','EXECUTE')
  or has_table_privilege('anon','public.live_voice_credit_sessions','SELECT') then
  raise exception 'Meter exposed to client database roles';
 end if;
end $$;
