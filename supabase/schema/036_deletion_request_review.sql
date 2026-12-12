-- Owner-requested deletion review. Never performs or schedules permanent erasure.
create table public.account_deletion_requests(
 user_id uuid primary key references public.profiles(id) on delete cascade,
 state text not null check(state in ('requested','withdrawn')),
 requested_at timestamptz not null default now(),
 withdrawn_at timestamptz
);
alter table public.account_deletion_requests enable row level security;
revoke all on public.account_deletion_requests from public,anon,authenticated;
grant select,insert,update on public.account_deletion_requests to service_role;
create function public.stage514_deletion_request(p_user uuid,p_session uuid,p_action text) returns jsonb language plpgsql security invoker set search_path='' as $$
declare d public.account_deletion_requests%rowtype; pre jsonb;
begin
 perform pg_advisory_xact_lock(hashtextextended(p_user::text,2));
 if public.stage5_session_deadline(p_user,p_session) is null then raise exception 'session_expired';end if;
 if not exists(select 1 from public.profiles where id=p_user and onboarding_completed) then raise exception 'profile_incomplete';end if;
 if p_action='request' then
  pre:=public.stage58_deletion_preflight(p_user);
  if (pre->>'active_work')::boolean then return jsonb_build_object('state','active_work');end if;
  insert into public.account_deletion_requests(user_id,state) values(p_user,'requested')
  on conflict(user_id) do update set state='requested',requested_at=now(),withdrawn_at=null where account_deletion_requests.state='withdrawn';
 elsif p_action='withdraw' then
  update public.account_deletion_requests set state='withdrawn',withdrawn_at=now() where user_id=p_user and state='requested';
 elsif p_action is distinct from 'status' then raise exception 'invalid_request';
 end if;
 select * into d from public.account_deletion_requests where user_id=p_user;
 return jsonb_build_object('state',coalesce(d.state,'none'),'requested_at',d.requested_at,'withdrawn_at',d.withdrawn_at,'permanent_deletion_enabled',false);
end$$;
revoke all on function public.stage514_deletion_request(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.stage514_deletion_request(uuid,uuid,text) to service_role;
