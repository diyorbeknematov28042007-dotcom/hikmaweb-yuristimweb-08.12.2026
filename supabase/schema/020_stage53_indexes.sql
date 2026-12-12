create index if not exists stage53_requests_conversation on public.ai_requests(conversation_id);
create index if not exists stage53_bot_thread_conversation on public.bot_threads(conversation_id);
create index if not exists stage53_bot_updates_owner on public.bot_updates(user_id);
create index if not exists stage53_credit_events_request on public.credit_events(request_id);
create index if not exists stage53_recovery_owner on public.password_recovery_claims(user_id,claimed_at);
create index if not exists stage53_revoked_owner on public.revoked_app_sessions(user_id,expires_at);