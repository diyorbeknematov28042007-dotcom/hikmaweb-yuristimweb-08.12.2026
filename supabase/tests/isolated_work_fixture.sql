-- Synthetic isolated PostgreSQL service only; never run this against a linked Supabase project.
create role anon;
create role authenticated;
create role service_role;
create schema auth;
create table auth.users(id uuid primary key);
create table auth.sessions(id uuid primary key,user_id uuid not null references auth.users(id));
create table public.profiles(id uuid primary key references auth.users(id) on delete cascade,onboarding_completed boolean not null default true);
create table public.ai_conversations(id uuid primary key,user_id uuid references public.profiles(id),deleted_at timestamptz,archived_at timestamptz);
create table public.ai_modes(mode text primary key,enabled boolean not null,free_preview boolean not null);
insert into public.ai_modes values('work',true,false);
create table public.ai_requests(id uuid primary key,user_id uuid references public.profiles(id),status text);
create table public.bot_jobs(id uuid primary key,user_id uuid references public.profiles(id),state text);
create table public.workspace_jobs(id uuid primary key,user_id uuid references public.profiles(id),state text);
-- Session lookup mock is deliberately limited: exercise actual checkpoint SQL and row locking, not Supabase Auth.
create function public.stage5_session_deadline(p_user uuid,p_session uuid) returns timestamptz language sql set search_path='' as $$
select now()+interval '24 hours' from auth.sessions where id=p_session and user_id=p_user
$$;
