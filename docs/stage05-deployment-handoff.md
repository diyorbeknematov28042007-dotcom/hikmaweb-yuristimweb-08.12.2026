# Stage 05 — deployment handoff (2026-12-12)

**Update:** 039/040 were applied and verified on 2026-12-12 after deployment 8ac1315630. Do not execute those scripts again as pending steps. Refer to docs/stage05-closure-evidence.md for latest results. The checklist below is retained as historical rollout guidance.

No manual Vercel deploy or production migration was requested today; the Owner will redeploy after quota becomes available. GitHub automatic deployment may still be triggered by a push. A daily cap error does not guarantee it resets at midnight Tashkent time.

## After quota is available
1. Deploy the latest main commit once. Check the exact Git commit in Vercel READY. Verify Cloudflare worker's latest Git deployment and fresh bot/workspace heartbeats. Do not redeploy the old d5a6d46 build by mistake.
2. Verify /opscheck, ordinary /ask, /jobs, /stop, the profile Telegram identity page, sign-in/refresh and the admin Web/Mini App queue canary. Check durable AI status, delivery and credits. Do not enable global workspace queue or Work yet.
3. Confirm old workers have drained and no jobs or AI requests are running; apply supabase/post-deploy/039_strict_admission.sql to remove temporary compatibility from 038. Never apply 039 before matching server code is deployed. If rolling back to a legacy worker, reapply 038 deliberately before accepting jobs.
4. Apply supabase/post-deploy/040_terminal_reconciliation.sql after validating it in an isolated environment; run the rollback test fixture there. New sweep reconciles terminal AI status without replay, and never invents successful Telegram delivery. Inspect read-only scripts/release-audit.sql.
5. Test stop before admission, stop during generation, expiry, reconnect, credit settlement, session revocation, and cross-channel exclusion. No production user data should be deleted for a test.
6. Keep the global Web queue disabled until real acceptance. Keep Work disabled and global paid budget at zero until approved pricing and provider-side caps.

## Backup
scripts/encrypted-db-backup.sh is an operator-side tool, not an automated production backup. On a trusted machine install Supabase CLI, Docker, age and sha256sum. Create an encrypted private temporary volume and an output directory outside this repository. Supply private environment variables YURISTIM_DB_URL, YURISTIM_BACKUP_DIR, YURISTIM_BACKUP_WORKDIR, YURISTIM_AGE_RECIPIENT (public encryption recipient), YURISTIM_ENCRYPTED_WORKDIR_CONFIRMED=yes. Do not commit or paste secrets. The script stages three logical dumps on the encrypted volume, encrypts a compressed archive, writes a ciphertext checksum, and removes staging files. Separate dumps do not guarantee one consistent point-in-time snapshot; quiesce writes for a planned consistent maintenance backup. Never restore to production for testing. Independently preserve Storage objects, Auth/Storage schema changes, migration history and other required configuration per official Supabase guidance. Verify decryption and restore in an isolated environment; don't run restored Cron/provider/Telegram side effects. See docs/backup-recovery.md. No real backup or restore performed.
Official source: https://supabase.com/docs/guides/platform/migrating-within-supabase/backup-restore

## Long-running Work
Existing durable jobs are bounded by the current function/provider timeouts, not multi-hour agent execution. A future workflow needs persistent per-step checkpoints, immutable step input and request identity, individual reservations, verified completion evidence, safe cancellation, bounded retry only when definitely not accepted, explicit whole-task budget and retention rules. It must not use free Gemini for confidential legal work. No long-running paid orchestration is enabled; document-processing and provider integrations remain separate release gates.

## Still blocked
Real encrypted backup/restore drill, financial/deletion retention policy and actual processing, leaked-password protection availability, coordinated key rotation, real concurrent database/provider load testing, device acceptance and final security review. Mock parallel tests are not live throughput benchmarks. Stage 05 remains OPEN.
