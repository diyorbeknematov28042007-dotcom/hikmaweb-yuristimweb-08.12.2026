-- Separate, versioned voice notice acknowledgement. Never stores audio or transcripts.
create table if not exists public.live_voice_notice_ack (
 user_id uuid primary key references public.profiles(id) on delete cascade,
 notice_version text not null,
 acknowledged_at timestamptz not null default now()
);
alter table public.live_voice_notice_ack enable row level security;
revoke all on public.live_voice_notice_ack from public, anon, authenticated;
grant select, insert, update, delete on public.live_voice_notice_ack to service_role;
