create function public.stage54_history_before(p_user uuid,p_thread uuid,p_before bigint) returns jsonb language plpgsql security invoker set search_path='' as $$
declare result jsonb;
begin
 if p_before is null or p_before<=0 then raise exception 'invalid_request';end if;
 if not exists(select 1 from public.ai_conversations where id=p_thread and user_id=p_user and deleted_at is null) then raise exception 'thread_not_found';end if;
 select jsonb_build_object('messages',coalesce(jsonb_agg(to_jsonb(q) order by q.id) filter(where q.rn<=50),'[]'::jsonb),'has_more',count(*)>50) into result
 from (select x.*,row_number() over(order by x.id desc) rn from (select id,role,content,mode,request_id,created_at from public.ai_messages where conversation_id=p_thread and id<p_before order by id desc limit 51)x)q;
 return result;
end$$;
revoke all on function public.stage54_history_before(uuid,uuid,bigint) from public,anon,authenticated;
grant execute on function public.stage54_history_before(uuid,uuid,bigint) to service_role;