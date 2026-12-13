-- Shared account-scoped acknowledgement of the free AI privacy notice.
-- Not an acceptance of a draft public offer. No prompts or personal case data stored.
create table if not exists public.preview_notice_ack (
 user_id uuid primary key references public.profiles(id) on delete cascade,
 notice_version text not null check (notice_version = 'free_ai_notice_v2'),
 acknowledged_at timestamptz not null default now()
);
alter table public.preview_notice_ack enable row level security;
revoke all on public.preview_notice_ack from public, anon, authenticated;
grant select, insert, update, delete on public.preview_notice_ack to service_role;
