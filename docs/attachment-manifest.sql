-- Review/staging SQL, NOT applied to production. No legislation data stored.
-- Bucket must be created using supported Storage API. Do not mutate storage.objects.
begin;
create table public.user_attachments (
 id uuid primary key,
 user_id uuid not null, -- retained until object cleanup even if account is deleted
 object_path text not null unique,
 original_name text not null check (char_length(original_name) between 1 and 150),
 mime_type text not null check (mime_type in ('application/pdf','image/png','image/jpeg','image/webp','application/vnd.openxmlformats-officedocument.wordprocessingml.document','text/plain')),
 declared_size integer not null check (declared_size between 1 and 5242880),
 state text not null default 'pending' check (state in ('pending','ready','consumed','deleting')),
 created_at timestamptz not null,
 expires_at timestamptz not null check (expires_at=created_at+interval '3 hours'),
 cleanup_retry_at timestamptz,
 check (object_path = user_id::text||'/'||id::text||'.'||case mime_type
  when 'application/pdf' then 'pdf' when 'image/png' then 'png' when 'image/jpeg' then 'jpg'
  when 'image/webp' then 'webp' when 'text/plain' then 'txt' else 'docx' end)
);
alter table public.user_attachments enable row level security;
revoke all on public.user_attachments from public, anon, authenticated;
grant select,insert,update,delete on public.user_attachments to service_role;
create index user_attachments_owner_idx on public.user_attachments(user_id);
create index user_attachments_expiry_idx on public.user_attachments(expires_at);

-- Serialize manifest grants (including abandoned uploads). Bound actual possible bytes by
-- global row count times bucket maximum even if a client understates declared bytes.
create function public.attachment_reserve_v1(p_user uuid,p_id uuid,p_path text,p_name text,p_mime text,p_size integer,p_count integer)
returns public.user_attachments
language plpgsql security invoker set search_path = ''
as $$
declare r public.user_attachments; n bigint; bytes bigint; t timestamptz;
begin
 if p_count is null or p_count not in (3,10) then raise exception 'attachment_invalid'; end if;
 perform pg_catalog.pg_advisory_xact_lock(6834701261::bigint);
 if not exists(select 1 from public.profiles where id=p_user and onboarding_completed) then raise exception 'attachment_not_found'; end if;
 if not exists(select 1 from public.ai_modes where mode='work' and enabled and provider='openai' and not free_preview and model is not null)
 then raise exception 'attachment_provider_disabled'; end if;
 if (select count(*) from public.user_attachments)>=100 then raise exception 'attachment_limit'; end if;
 select count(*),coalesce(sum(declared_size),0) into n,bytes from public.user_attachments where user_id=p_user;
 if n>=p_count or bytes+p_size>5242880 then raise exception 'attachment_limit'; end if;
 t:=pg_catalog.date_trunc('milliseconds',pg_catalog.clock_timestamp());
 insert into public.user_attachments(id,user_id,object_path,original_name,mime_type,declared_size,created_at,expires_at)
 values(p_id,p_user,p_path,p_name,p_mime,p_size,t,t+interval '3 hours') returning * into r;
 return r;
end $$;
revoke all on function public.attachment_reserve_v1(uuid,uuid,text,text,text,integer,integer) from public,anon,authenticated;
grant execute on function public.attachment_reserve_v1(uuid,uuid,text,text,text,integer,integer) to service_role;

create function public.attachment_confirm_v1(p_user uuid,p_id uuid)
returns boolean language plpgsql security invoker set search_path=''
as $$
begin
 update public.user_attachments set state='ready' where id=p_id and user_id=p_user
 and state='pending' and expires_at>pg_catalog.clock_timestamp();
 return found;
end $$;
revoke all on function public.attachment_confirm_v1(uuid,uuid) from public,anon,authenticated;
grant execute on function public.attachment_confirm_v1(uuid,uuid) to service_role;

-- Future generation leases must extend this predicate before attachment analysis is enabled.
-- Signed uploads last 2 hours; retain the manifest until after their expiry and grace period.
create function public.attachment_cleanup_claim_v1()
returns setof public.user_attachments language sql security invoker set search_path=''
as $$
 with eligible as (
 select id from public.user_attachments
 where expires_at <= pg_catalog.clock_timestamp()
 and (cleanup_retry_at is null or cleanup_retry_at <= pg_catalog.clock_timestamp())
 order by expires_at limit 5 for update skip locked
 )
 update public.user_attachments a set state='deleting',cleanup_retry_at=pg_catalog.clock_timestamp()+interval '5 minutes'
 from eligible e where a.id=e.id returning a.*;
$$;
revoke all on function public.attachment_cleanup_claim_v1() from public,anon,authenticated;
grant execute on function public.attachment_cleanup_claim_v1() to service_role;

-- One-time claim: consume before reading bytes, even when generation fails.
-- A 5 minute remaining lifetime exceeds the bounded synchronous API request.
-- No durable queues, replay or regeneration are permitted for this pilot.
create function public.attachment_consume_images_v1(p_user uuid,p_ids uuid[])
returns setof public.user_attachments language plpgsql security invoker set search_path=''
as $
declare n integer; t timestamptz;
begin
 n:=pg_catalog.cardinality(p_ids);
 if n is null or n not between 1 and 3 or (select count(distinct x) from pg_catalog.unnest(p_ids) x)<>n then raise exception 'attachment_invalid'; end if;
 t:=pg_catalog.clock_timestamp();
 perform 1 from public.user_attachments where id=any(p_ids) and user_id=p_user order by id for update;
 if (select count(*) from public.user_attachments where id=any(p_ids) and user_id=p_user and state='ready' and expires_at>t+interval '5 minutes' and mime_type in ('image/png','image/jpeg','image/webp'))<>n then raise exception 'attachment_not_ready'; end if;
 if (select coalesce(sum(declared_size),0) from public.user_attachments where id=any(p_ids) and user_id=p_user)>5242880 then raise exception 'attachment_limit'; end if;
 return query update public.user_attachments set state='consumed' where id=any(p_ids) and user_id=p_user returning *;
end $;
revoke all on function public.attachment_consume_images_v1(uuid,uuid[]) from public,anon,authenticated;
grant execute on function public.attachment_consume_images_v1(uuid,uuid[]) to service_role;

commit;
