create or replace function public.stage2_grant_subscription(p_user uuid,p_key text,p_start timestamptz) returns uuid language plpgsql security invoker set search_path='' as $$
declare gid uuid; begin
 if p_start is null or p_start>now() or p_start+interval '30 days'<=now() or p_key is null or length(p_key)<8 then raise exception 'invalid_grant'; end if;
 perform pg_advisory_xact_lock(hashtextextended(p_user::text,2));
 perform public.stage2_weekly(p_user);
 if exists(select 1 from public.credit_lots where user_id=p_user and kind='subscription' and expires_at>p_start and grant_key<>'subscription:'||p_key) then raise exception 'subscription_exists'; end if;
 insert into public.credit_lots(user_id,kind,grant_key,granted,remaining,starts_at,expires_at) values(p_user,'subscription','subscription:'||p_key,70000,70000,p_start,p_start+interval '30 days') on conflict(user_id,grant_key) do nothing returning id into gid;
 if gid is not null then insert into public.credit_events(user_id,kind,amount) values(p_user,'grant',70000);else select id into gid from public.credit_lots where user_id=p_user and grant_key='subscription:'||p_key;end if;return gid;
end$$;
