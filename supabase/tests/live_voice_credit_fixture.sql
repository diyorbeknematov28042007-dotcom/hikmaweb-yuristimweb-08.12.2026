-- Apply only in a synthetic database, after 002 and the existing voice-session migration.
create table public.profiles (
 id uuid primary key references auth.users(id) on delete cascade,
 onboarding_completed boolean not null
);
create table public.ai_admission (request_id uuid, state text, attempts integer, expires_at timestamptz);
create table public.ai_attempts (request_id uuid, attempt integer);
