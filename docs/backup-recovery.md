# Yuristim database recovery gate
Current production organization: Free plan (verified 2026-12-12).
Official guidance: https://supabase.com/docs/guides/platform/backups
Official logical backup and restore procedure: https://supabase.com/docs/guides/platform/migrating-within-supabase/backup-restore

Free tier should use regular off-site logical backups. Do not assume scheduled daily restore points exist.
Do not commit dumps, database connection strings, credentials or private records to GitHub, or send them to chat.
Owner/operator must choose encrypted off-site storage and an isolated restore target with no connection to the live application.
Use the supported Supabase CLI db dump procedures for roles, schema and data; review CLI help and official migration documentation before use. Keep Storage objects separately if added, and preserve required auth data using the supported procedure. Environment variables and third-party configuration are separate from database dumps.
Before restoring, verify target identity and isolation; never point a recovery drill at the live project. Disable Cron jobs, external Telegram delivery and AI provider access in the restored environment before any smoke tests. Use synthetic test credentials, not real account passwords.
Validate schema/migration compatibility, RLS/grants, owner isolation, auth/session deadlines, credit lot activation and balances, request settlement, bot queue state, and capacity/budget limits. Do not replay production queued jobs or external notifications. Record actual duration, recovery point, checksum, and test result privately.
Proposed target before launch: daily encrypted backup; restore exercise before release and after material schema changes. This is a proposed operating cadence, not a configured automation or measured RPO/RTO.
As of this revision, no production dump has been exported and no isolated restore has been performed. Production Free plan and lack of a verified isolated restore target remain release blockers. No paid plan, branch, or project created.
