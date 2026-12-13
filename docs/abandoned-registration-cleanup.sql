-- Only abandoned, unverified, data-free registration drafts; never a completed or Telegram-linked account.
-- Executed by the database owner, not exposed to PostgREST.
create schema if not exists yuristim_maintenance;
revoke all on schema yuristim_maintenance from public, anon, authenticated, service_role;
create or replace function yuristim_maintenance.cleanup_abandoned_registrations(p_dry_run boolean default true)
returns integer language plpgsql security invoker set search_path = '' as $$
declare
  candidate record;
  dependency record;
  protected boolean;
  affected integer := 0;
  removed integer;
  cutoff timestamptz := now() - interval '24 hours';
begin
  -- Serialize runs. Do not wait on accounts being linked, signed in or otherwise modified.
  if not pg_try_advisory_xact_lock(724018, 1) then return 0; end if;
  for candidate in
    select p.id
    from public.profiles p join auth.users u on u.id=p.id
    where p.onboarding_completed is not true and p.telegram_id is null
      and p.telegram_linked_at is null and p.display_name is null
      and p.preferred_language is null and p.preferred_theme is null
      and p.created_at <= cutoff and u.created_at <= cutoff
      and coalesce(u.last_sign_in_at,u.created_at) <= cutoff
      and coalesce(u.updated_at,u.created_at)<=cutoff
      and u.deleted_at is null and u.is_anonymous is not true
      and u.role='authenticated' and u.email=p.username||'@accounts.yuristim.invalid'
      and not exists (select 1 from auth.sessions s where s.user_id=p.id
        and (s.created_at>cutoff or s.updated_at>cutoff or s.refreshed_at>(cutoff at time zone 'UTC')))
      and not exists (select 1 from auth.identities i where i.user_id=p.id and i.provider is distinct from 'email')
      and not exists (select 1 from auth.mfa_factors m where m.user_id=p.id)
      and not exists (select 1 from auth.webauthn_credentials m where m.user_id=p.id)
      and not exists (select 1 from auth.oauth_consents m where m.user_id=p.id)
      and not exists (select 1 from auth.oauth_authorizations m where m.user_id=p.id)
      and not exists (select 1 from storage.objects o where o.owner=p.id or o.owner_id=p.id::text
        or p.id::text=any(string_to_array(o.name,'/')))
      and not exists (select 1 from public.ai_conversations x where x.user_id=p.id)
      and not exists (select 1 from public.ai_requests x where x.user_id=p.id)
      and not exists (select 1 from public.credit_events x where x.user_id=p.id)
      and not exists (select 1 from public.credit_lots x where x.user_id=p.id)
      and not exists (select 1 from public.campus_progress x where x.user_id=p.id)
      and not exists (select 1 from public.login_events x where x.user_id=p.id)
      and not exists (select 1 from public.bot_jobs x where x.user_id=p.id)
      and not exists (select 1 from public.bot_threads x where x.user_id=p.id)
      and not exists (select 1 from public.bot_updates x where x.user_id=p.id)
      and not exists (select 1 from public.work_runs x where x.user_id=p.id)
      and not exists (select 1 from public.workspace_jobs x where x.user_id=p.id)
      and not exists (select 1 from public.preview_notice_ack x where x.user_id=p.id)
      and not exists (select 1 from public.account_deletion_requests x where x.user_id=p.id)
      and not exists (select 1 from public.password_recovery_claims x where x.user_id=p.id)
      and not exists (select 1 from public.revoked_app_sessions x where x.user_id=p.id)
    order by p.created_at,p.id
    limit 50 for update of p,u skip locked
  loop
    -- Fresh snapshot after acquiring row locks. New profile/auth FK inserts cannot race the deletion.
    if exists (select 1 from auth.sessions s where s.user_id=candidate.id
       and (s.created_at>cutoff or s.updated_at>cutoff or s.refreshed_at>(cutoff at time zone 'UTC')))
       or exists (select 1 from storage.objects o where o.owner=candidate.id or o.owner_id=candidate.id::text
          or candidate.id::text=any(string_to_array(o.name,'/')))
       or exists (select 1 from auth.identities i where i.user_id=candidate.id and i.provider is distinct from 'email')
       or exists (select 1 from auth.mfa_factors m where m.user_id=candidate.id)
       or exists (select 1 from auth.webauthn_credentials m where m.user_id=candidate.id)
       or exists (select 1 from auth.oauth_consents m where m.user_id=candidate.id)
       or exists (select 1 from auth.oauth_authorizations m where m.user_id=candidate.id)
    then continue; end if;
    protected := false;
    -- Protect any current or future public FK referencing the profile or Auth user.
    for dependency in
      select n.nspname as ns,c.relname as tab,a.attname as col
      from pg_catalog.pg_constraint fk
      join pg_catalog.pg_class c on c.oid=fk.conrelid
      join pg_catalog.pg_namespace n on n.oid=c.relnamespace
      join pg_catalog.pg_attribute a on a.attrelid=c.oid and a.attnum=fk.conkey[1]
      where fk.contype='f' and fk.confrelid in ('public.profiles'::regclass,'auth.users'::regclass)
        and n.nspname='public' and fk.conrelid<>'public.profiles'::regclass
    loop
      execute format('select exists(select 1 from %I.%I where %I=$1)',dependency.ns,dependency.tab,dependency.col)
         into protected using candidate.id;
      if protected then exit; end if;
    end loop;
    if protected then continue; end if;
    -- Dry run is default; only explicit false permits deletion.
    if p_dry_run is distinct from false then affected:=affected+1; continue; end if;
    delete from auth.users u where u.id=candidate.id
      and exists(select 1 from public.profiles p where p.id=u.id
        and p.onboarding_completed is not true and p.telegram_id is null and p.telegram_linked_at is null
        and p.display_name is null and p.created_at<=cutoff);
    get diagnostics removed=row_count;
    affected:=affected+removed;
  end loop;
  return affected;
end
$$;
revoke all on function yuristim_maintenance.cleanup_abandoned_registrations(boolean) from public, anon, authenticated, service_role;
