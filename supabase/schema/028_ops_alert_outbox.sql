-- One notification attempt per incident opening. No private payloads in this outbox.
create table public.ops_alert_attempts(
 code text not null references public.ops_incidents(code),
 opened_at timestamptz not null,
 state text not null default 'sending' check(state in ('sending','sent','failed','unknown')),
 claimed_at timestamptz not null default now(),
 finished_at timestamptz,
 primary key(code,opened_at)
);
alter table public.ops_alert_attempts enable row level security;
revoke all on public.ops_alert_attempts from public,anon,authenticated;
grant select,insert,update on public.ops_alert_attempts to service_role;
create function public.stage57_claim_alert() returns jsonb language plpgsql security invoker set search_path='' as $$
declare i public.ops_incidents%rowtype;
begin
 perform pg_advisory_xact_lock(hashtextextended('yuristim-ops-alerts',57));
 update public.ops_alert_attempts set state='unknown',finished_at=now() where state='sending' and claimed_at<now()-interval '5 minutes';
 select x.* into i from public.ops_incidents x where x.active and x.opened_at is not null and x.checked_at>now()-interval '15 minutes'
 and not exists(select 1 from public.ops_alert_attempts a where a.code=x.code and a.opened_at=x.opened_at)
 order by x.opened_at,x.code limit 1;
 if not found then return null;end if;
 insert into public.ops_alert_attempts(code,opened_at) values(i.code,i.opened_at) on conflict do nothing;
 if not found then return null;end if;
 return jsonb_build_object('code',i.code,'opened_at',i.opened_at,'count',i.affected_count);
end$$;
create function public.stage57_finish_alert(p_code text,p_opened_at timestamptz,p_state text) returns boolean language plpgsql security invoker set search_path='' as $$
begin
 if p_state not in ('sent','failed','unknown') then return false;end if;
 update public.ops_alert_attempts set state=p_state,finished_at=now() where code=p_code and opened_at=p_opened_at and state='sending';
 return found;
end$$;
revoke all on function public.stage57_claim_alert(),public.stage57_finish_alert(text,timestamptz,text) from public,anon,authenticated;
grant execute on function public.stage57_claim_alert(),public.stage57_finish_alert(text,timestamptz,text) to service_role;
