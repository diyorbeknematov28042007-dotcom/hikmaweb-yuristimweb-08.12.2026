# Yuristim — Stage 01 Authentication

Status: Stage 01.1 Authentication UX & Design implementation pushed; final Owner acceptance remains open. Stage 02 implementation in progress; provider activation and final acceptance pending.

## Architecture
One account in Supabase Auth and public.profiles. Website/Mini App share frontend. Vercel serverless API handles privileged authentication operations against Supabase. Cloudflare Worker receives Telegram webhook and calls the same backend. No separate bot user database. This implementation uses Vercel API as the server-side authentication adapter, not Supabase Edge Functions.

## Registration and login
- Username: 8–64 ASCII letters, digits or underscores; optional initial @; case insensitive.
- Password: at least 8 characters, at most 72 UTF-8 bytes.
- Registration creates the account and restricted onboarding session, then Telegram verification, then display name. On completion, the onboarding session is revoked and the user is directed to explicit username/password login.
- Web Telegram login: authorization code flow with PKCE, signed state cookie and RS256 ID token verification.
- Mini App: server verifies signed initData, timestamp and single-use proof.
- A Telegram account must be linked to a username/password account before Telegram-only sign-in.
- Name and Telegram linking are mandatory before the welcome screen.
- Session renewal and logout supported. Browser sessionStorage holds user tokens; no long-lived service-role key reaches the browser. Closing the tab may require login again.
- Bot /start distinguishes linked and unregistered accounts.

## Owner deployment
1. Use Supabase project Yuristimweb (okyacdxtzhlxhldgfbez). Both SQL schemas are already applied there. Do not re-run them. In Authentication settings, keep email/password provider enabled, disable public self-signup and anonymous sign-in; registration uses server admin API.
2. Create a **new** Telegram bot in BotFather (do not reuse the old project's bot unless intentionally migrating it). In Login Widget use OpenID Connect, RS256. Save Client ID and Client Secret.
3. Import this repository into a new Vercel project. Root directory is repository root, framework Other. Build settings are in vercel.json. Set all server environment variables in .env.example; use the production HTTPS origin for APP_URL (no trailing path). SUPABASE_ANON_KEY is the legacy anon key; SUPABASE_SERVICE_ROLE_KEY is the legacy service_role key. Never commit real values. Generate a random 32-byte hex string for TELEGRAM_WEBHOOK_SECRET and reuse that value in Worker and webhook setup.
4. In BotFather Login Widget Allowed URLs add the production origin and exact callback: APP_URL/api/telegram?action=callback. Set Mini App URL to APP_URL. Deploy or redeploy after setting variables. The production origin and API must be reachable by Telegram and the Worker without a Vercel login wall.
5. Deploy bot/worker.js as a new Cloudflare Worker named hikmaweb-yuristimweb-08-12-2026. Use bot/wrangler.toml. Set TELEGRAM_BOT_TOKEN and TELEGRAM_WEBHOOK_SECRET as encrypted secrets; APP_URL as environment variable. No Supabase secrets are needed in the Worker.
6. Set the Telegram webhook via a secure local terminal, using environment variables (never send token to chat or commit it):
```sh
curl -fsS -X POST "https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}/setWebhook" \
  --data-urlencode "url=${WORKER_URL}" \
  --data-urlencode "secret_token=${TELEGRAM_WEBHOOK_SECRET}"
curl -fsS "https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}/getWebhookInfo"
```
7. Verify using a new test account:
   - Web registration, duplicate username rejection, wrong password rejection.
   - Username/password registration, mandatory Telegram linking via OIDC, name capture, completion, then explicit login.
   - Logout and repeat login via Telegram; same profile.
   - Bot /start and Mini App link for new and linked users.
   - Mini App registration, Telegram link, name and subsequent Telegram login (reopen Mini App to obtain fresh signed data).
   - Attempt linking same Telegram account to another profile: must fail.
   - Refresh, logout and reopening behavior.
   - Verify no service-role key or server source exposed in static assets.

## Checks
GitHub Actions runs syntax checks, fifteen regression tests and static build checks. SQL rate limit tested against actual Supabase project, first request allowed and second rejected; RLS enabled on all three tables. Two INFO security advisor findings for service-role-only tables without policies are intentional deny-by-default configuration.
CI and E2E results must be verified separately. The source environment cannot reach GitHub via git clone, and real deployment requires Owner secrets.

## Known boundaries
No password reset flow, legal services, credits, main app or profile management in Stage 01. Stage 02 is a separate approved task. A public signup disabled setting, valid Telegram credentials and exact callback URLs are required. No production deployment has been performed by this chat.

## Stage 01.1 UX & Design
- White/emerald welcome screen, source-derived SVG logo, Inter with system font fallback, SVG icons, system dark mode, safe-area-aware responsive layout and reduced-motion support.
- UZ/RU/EN translations across all auth screens, guidance and error states; language stored locally.
- Registration: credentials with confirmation and debounced availability check → protection explanation → Telegram instructions → verification/loading → name → success → explicit login.
- Login: username/password form or Telegram option with guide. Incomplete profiles resume onboarding and cannot enter the completed state.
- Mini App uses signed initData and instructs users to reopen if its one-time proof expires or is consumed. Web OIDC redirects use the existing approved callback. Loading screens display before the redirect and when processing the callback; the external Telegram page controls its own UI.
- No additional environment variables or database migrations required. Owner should retest web and Mini App, and rotate the exposed test bot credentials before closing Stage 01.


## Stage 02 — AI workspace, bot, gateway (Owner-approved scope)

Implemented: shared mobile-first Web/Mini App workspace, Conversation/Work mode selection, database-backed conversations, server-sent streaming, cancellation, regeneration, copying, browser read-aloud/voice input where available, basic Markdown tables and locally bundled math rendering. Work supports bounded local text extraction from searchable PDF, DOCX, TXT, MD, CSV, JSON; Word export is a plain-text formatted draft. Original file bytes are not retained; extracted text is stored in the conversation and sent to the chosen provider only when the user submits it. Scans/OCR, image analysis, legacy DOC and full-fidelity PDF generation are not implemented. Voice availability depends on browser/device language support. File size/count limits shown in UI are 5 MB / 3 Free, 50 MB / 10 Pro, with a 50 MB total safety cap and 90,000 extracted-character cap; configured model context may impose lower limits.

Supabase migrations 003–008 are applied to Yuristimweb. Service-role-only tables/RPCs, owner-scoped chat access, atomic credit reservation and settlement, Tashkent Monday weekly grant, subscription grant (70,000 / 30 days), request deduplication, cancel flag, stale recovery, usage/latency/pricing snapshots. No payment UI or automatic purchase activation in this stage. One running request per account for now. Subscription grant is an internal server operation; never grant a subscription without confirmed payment. Database is the backend data/authorization source; Vercel hosts the existing server-side API adapter and provider gateway (not a separate Supabase Edge Function).

Gateway provider adapters use Gemini streamGenerateContent and OpenAI Responses SSE, with configured model IDs and input/output/cached-token tariffs in ai_modes. Both entries remain disabled until Owner selects exact models and approves tariffs, context/output caps and USD-to-UZS conversion policy. The price is computed from returned token usage and the approved tariff snapshot, not an invoice feed; pricing tiers or extra provider charges must be covered by the approved model tariff. Reserve is a conservative text estimate; settlements never exceed reserved credit, unexpected overruns are flagged. Failed requests refund credits; cancelled requests charge only reported usage; unknown provider usage is flagged and not charged. No live paid requests made during development. Legal source registry accepts only reviewed Lex.uz references; expired entries are excluded. Corpus population/review is incomplete; unverified answers carry an explicit warning. 

Bot: only Conversation mode; shared account, thread history and credits. /start, /menu, /new, /balance and text questions. Other services redirect to the existing general Mini App entry until Owner provides specific destinations. Optional TELEGRAM_WELCOME_STICKER accepts approved Telegram sticker file_id; not configured yet. Separate BOT_GATEWAY_SECRET required for bot-to-gateway calls, independent of the webhook secret.

### Activation / Owner handoff
1. Agree on Gemini and OpenAI model versions, actual published tariffs, limits and exchange-rate policy. Developer configures ai_modes only after approval.
2. Owner obtains API keys and enables provider billing. Add GEMINI_API_KEY and OPENAI_API_KEY to Vercel Production environment variables. No client-side keys.
3. Owner generates a new strong BOT_GATEWAY_SECRET and sets identical secret in Vercel and Cloudflare Worker. Rotate previously exposed Stage 01 bot token and webhook secret, update both services and re-register webhook. Do not share secret values in chat or GitHub.
4. Supply optional sticker file_id and exact service destinations later.
5. Verify real Web/Mini App login, both modes, streaming, cancellation, regeneration, document extraction/export, bot Conversation only, cross-platform history and final credit reconciliation. No Stage 02 completion or Stage 03 transition before real acceptance.


## Stage 02.1 — Gateway capacity and reliability

Status: capacity-control implementation added; real-provider activation and end-to-end load verification remain pending.

- Supabase migrations 009–012: provider-wide admission configuration, bounded FIFO waiting queue, rolling quotas, parallel leases, circuit-breaker cooldown, bucket aggregates and consolidated status. All new tables are RLS-enabled and service-role only. The database lock serializes admission decisions across all web, Mini App, and bot instances.
- Each provider must have an explicitly verified RPM and TPM, with optional RPD; capacity rows start disabled. Default headroom is 80%, with conservative token reservation, an initial maximum of 8 concurrent requests and 32 waiting entries per provider. These are safety defaults, NOT measured provider limits or a 1,000-concurrent-user guarantee. Queue wait budget is 25 seconds; excess requests fail safely and reserved credits are released. RPD uses conservative rolling hourly aggregates, not a provider-specific calendar reset.
- Every upstream attempt, including retries, consumes its own quota permit. Only an explicit retryable HTTP 429 before any response event is automatically retried, at most twice, with jitter and Retry-After. Ambiguous timeouts, HTTP 5xx, credential and hard billing errors are not blindly retried; repeated temporary unavailability opens the circuit. No provider fallback.
- Cancellation is batched per warm server instance, with a durable database flag for other instances. Background history sync now fetches only newer messages when possible, with randomized 45–60 second foreground polling; account status queries are consolidated. Queue messages and overload errors are localized.
- Verified with rollback-only SQL tests: quota aggregation, parallel cap, FIFO, RPD, cancellation, credit refund, status and function privileges. JavaScript tests use simulated provider responses, not paid APIs.
- Deployment remains gated by approved model identifiers, prices, FX, account-specific provider limits and environment keys. No live provider calls were made. Before claiming production-scale throughput, run controlled concurrent load tests and compare admission latency, failure rates, database contention, provider usage, and billing reconciliation.
- This is a bounded synchronous admission queue, not a durable background execution system. Long-running Work jobs, resilient Telegram webhook decoupling (e.g. Cloudflare Queues), global monetary spend budgets, and production telemetry/alerts still require separate implementation and testing. Existing 110-second generation timeout remains. Do not enable paid infrastructure or invent quota values.


## Stage 02.2 — Temporary free Gemini preview / Work maintenance

Owner decision: use Gemini 3.5 Flash-Lite free-tier Muloqot while OpenAI billing is pending. Work remains selectable in web/Mini App, but displays the animated localized workspace maintenance screen and cannot generate. OpenAI key stays stored, capacity and mode remain disabled; no automatic paid fallback.

Gemini model ID: `gemini-3.5-flash-lite`. Owner dashboard quota: 15 RPM, 250000 input TPM, 500 RPD. Retain 80% headroom (12 RPM, 200000 conservatively estimated tokens/min, 400 attempts/rolling day), 8 active and 32 waiting requests maximum. Preview is explicitly zero-credit only for Gemini chat; no fake paid tariff or exchange rate. Reconfigure pricing and set free_preview=false before changing the Google project to paid billing.

Privacy: free Google services may use prompts/responses for service improvement and prohibit personal, confidential or sensitive information. General legal questions only; web/Mini App confirm each submission; Telegram preview uses /ask followed by a general question. Obvious identifiers are blocked, history and retrieved excerpts are not sent upstream during preview. This heuristic cannot guarantee removal of sensitive data. Do not open this as an unrestricted public legal service before paid-tier privacy review and applicable legal compliance. No attachments or Work generation. Stored conversation history remains viewable; preview does not send previous messages to Google.

Migration 013 and rollback SQL test verified zero-credit settlement, history and Work isolation. Real Gemini API smoke test still requires a signed-in tester using a non-sensitive general question; no paid provider call was made. 


## Stage 03 — Menu and service navigation (partial Owner-approved scope)

Approved five service entries: Yuristim AI, Yurist topish, Yuridik izlanish, Interaktiv xizmatlar, Yuristim Campus. Drawer includes new conversation, search, grouped history (Asia/Tashkent), pin/unpin, rename, archive/restore, remove. Mobile drawer occupies up to 85% width (maximum 340px), desktop dock at >=1000px. Preserves Stage 02 chat modes and existing profile panel. UZ/RU/EN navigation. No change to pricing or provider configuration.

Migration 014 is applied to Yuristimweb: account-scoped searchable title/message history, archived read-only chats and soft deletion (hidden and inaccessible via ordinary chat API; retained in DB for existing audit/credit ledger; full retention/purge policy still pending), service-role-only Campus progress. Mutations cannot affect another owner or a running request; archive/delete detaches bot thread. Search returns pages of 100 results.

Campus migrates the existing Yuristimlandingpage/exam catalog and the exact 100-question JPK midterm bank. Includes study navigation, Q&A search, flashcards, self-assessed exam simulation, known/review marks synchronized through the authenticated account, reading/sepia theme and contribution link from the source. Original materials are in Uzbek; they have not been independently verified as current law. Empty subjects/sections are honestly marked unpopulated. Legacy local-only progress is not imported. Study is not AI-powered and uses no AI credits.

Yurist topish and Yuridik izlanish are intentionally service entry screens until Owner approves internal requirements. Interaktiv xizmatlar is also a navigation entry, not a completed calculator implementation; its actual services remain for subsequent work. Bot menu includes Campus and service-specific Mini App URLs; browser OIDC redirect may return to general workspace if login is required. Cloudflare deployment and real device interaction need verification.

SQL rollback tests passed: title/content search, owner isolation, rename, pin, archive, restore, prevention of archived generation, deletion without losing ledger, Campus ownership and permissions. Stage 03 is not closed until Owner acceptance and remaining service scope is agreed. Stage 04 profile work has not started.


## Stage 03.1 — Workspace visual correction
Authenticated workspace now uses the full safe viewport; auth-only bottom-quarter constraint remains on auth screens. Full-height scrollable drawer, smaller navigation controls, search/archive icons, reduced backdrop, keyboard focus retained. Balance moved into profile; compact privacy warning preserves detailed disclosure and per-submission confirmation.

## Stage 04 — Profile and account settings
Implemented a full-height mobile profile (desktop modal), real display name/username and linked Telegram status, current plan, credit balance split into weekly/subscription/purchase lots with expiry dates, paginated credit ledger and per-request usage with filters, display name editing, current-password-verified password change with per-user throttle, sign-in methods, language and theme preferences, logout, Free/Pro plan and subscription information. Migration 015 applied in Yuristimweb; preferences stored per account and applied on workspace entry. The existing username-derived synthetic email makes username changes a separate auth migration; username is deliberately read-only. Telegram unlink/relink and password recovery remain unimplemented. No new payment provider or automatic renewal; checkout is intentionally unavailable. No new paid subscription grants. Work remains disabled by Owner decision; Muloqot preview is zero-credit. No real passwords were modified by development tests. SQL rollback tests passed for private profile summary, wallet, settings constraints and RPC privileges; real-device profile flows and real password-change acceptance remain pending. Stage 04 awaits Owner acceptance.


## Stage 05.1 — Telegram authentication and 24-hour session correction
Owner request: verify linked Telegram identity, add login history and bot security notices, avoid repeated manual login on returning to an existing session, and replace full-page Telegram instructions with a centered modal.
- Existing OIDC and Mini App HMAC validation retained. New Mini App sessions require fresh, unused signed initData; resume requires matching linked Telegram ID plus a valid existing session. The Mini App uses an AES-GCM encrypted Secure HttpOnly cookie, bounded by original session deadline. Automatic login on a fresh authenticated Telegram launch is allowed; deliberate sign-out disables auto-resume until manual sign-in (sign-out preference cookie expires after one year or browser storage clearing). Browser sessions remain tab/sessionStorage scoped, subject to browser restoration behavior. No perpetual refresh.
- Migration 016 applies a fixed 24-hour maximum from auth.sessions.created_at, honoring earlier Supabase not_after and revocation. Server checks it after authenticated identity verification, including AI/profile APIs and OIDC linking. Transient refresh failures preserve stored session. Existing sessions older than 24 hours require reauthentication; incomplete registrations may need manual sign-in on reopening.
- New successful password/Telegram sessions generate one account-scoped login event per session ID. Bot attempts security notification; delivery failure is recorded without blocking a successful sign-in. No notification for refresh or cookie resume. Profile > Security > Sign-in history and bot /logins return latest 20 events for the owner. Earlier logins are not reconstructed. No IP, credentials, or tokens included in messages/log history. No direct user session changes or live messages sent during development.
- Telegram confirmation guide is an accessible rectangular modal above existing sign-in/link screen, in UZ/RU/EN. It explains the official Telegram confirmation flow rather than collecting Telegram codes. Real Telegram approval UI is controlled by Telegram.
- SQL rollback verification passed for absolute deadline, earlier expiry, wrong owner, refresh not extending deadline, revocation, audit deduplication and grants. Browser cookie behavior, actual Telegram notifications and device-level login/resume/sign-out flows must still be tested, particularly iOS WebView privacy settings. If cookies are unavailable, a new launch can authenticate automatically with fresh Telegram proof; repeated use of stale proof is not allowed.


## Stage 05.2 — Workspace performance and remaining readiness audit (2026-12-11)
Migration 017 applied: one bootstrap response supplies profile, balance/modes and first active conversation page; server merges session deadline and profile lookup after Auth verification, and history owner check and message retrieval into one RPC. Added active/archive ordering indexes. Workspace-only memory cache (15 seconds, up to eight entries), in-flight read coalescing, invalidation on writes and disposal. No shared or persistent private-data cache. Chat composer is disabled while another conversation is being opened. Initial workspace no longer separately fetches profile, status and first menu page. SQL rollback tests passed for bootstrap, history, incremental sync, ownership, deletion, session authorization and privileges; CI run 48724014932 successful; Vercel code commit 32e6da9aa11c4494faeee33c37f4d8c06f82157f READY. Actual iPhone end-to-end timings not measured.

Audit snapshot: 1 completed Muloqot request in prior 7 days, recorded gateway latency 3686 ms; 1 login notification marked sent. This is not sufficient sample size for a reliability or latency SLA. Gemini preview active (15 RPM, 250000 TPM, 500 RPD nominal; 80% headroom); Work disabled. Zero active legal-source records verified within 30 days. All public ordinary tables have RLS enabled; no anon/authenticated direct table write grants or stage-prefixed function execution grants were found. Cloudflare latest deployment exists, exact source SHA and real bot delivery not verified.

Release blockers: free Gemini privacy restrictions and lack of vetted legal corpus/current-law verification; paid provider activation and tariffs/FX; device acceptance for login/resume/sign-out and account isolation, recovery/security revocation UX; production secrets rotation (Gateway secret previously shared in chat); durable background jobs and resilient bot webhook, cost ceilings, telemetry/alerts, load and reconciliation tests; checkout/subscription lifecycle; actual Lawyer Discovery, Legal Research and Interactive Services; content coverage and validation in Campus; data retention/purge and account deletion, backup/restore drills and admin operations. Existing history is limited to latest 200 messages (incremental sync supported, older-message pagination pending). Search over message bodies and high-scale queue contention need measurement. No additional paid services activated. Stage 05 remains open; do not treat this bounded code/database audit as penetration testing or production approval.


## Stage 05.3 — Technical stability and account security (2026-12-12)

- Migrations 018–020 applied to Yuristimweb. Active sessions are listed in Profile > Security, with current session distinguished, sign-in method and original expiry. Individual or all-other session termination uses an owner-scoped application-side revocation list; every existing app deadline check rejects revoked sessions. Direct authenticated profile SELECT was revoked because the browser exclusively uses the server API. Revocation does not delete native Supabase sessions or prevent a new valid Telegram login. Previously rendered/cached information cannot be remotely erased. No real user sessions revoked in development.
- Password recovery: fresh successful sign-in through the already-linked Telegram account, 5-minute eligibility, one-time server-side claim, per-account rate limit, explicit confirmation and blocking of other app sessions before setting the password. Username/password sessions and old/reused/foreign proofs cannot authorize recovery. Failed claims require a fresh sign-in. No real password changed in testing. Real Web/Mini App password recovery must still be acceptance-tested.
- Login attempts now have a username-derived server rate limit in addition to IP throttling. Workspace cache stores isolated snapshots, refuses stale in-flight results, and retries superseded reads once. History synchronization deduplicates messages and avoids overlapping history fetches. API 401/session expiry returns the workspace to sign-in; transient errors do not deliberately discard a valid session.
- Privacy-safe API telemetry records aborted, slow (>=1500 ms), and HTTP 5xx requests, plus 5% of other requests. Only allowlisted action, area, status, duration and abort flag; no user IDs, prompts, credentials, IPs or raw errors. Runtime log alerting, historical dashboards, SSE error-level monitoring and full E2E latency measurements remain pending.
- SQL rollback tests passed for active session scope, individual and other-session revocation, wrong-owner rejection, expiry, recovery eligibility and one-time claim. Six missing foreign-key covering indexes added and verified. Supabase security advisor returned 19 INFO findings for intentional server-only RLS tables without policies, and one WARN for leaked-password protection disabled. Review/enable the latter only with Owner approval if it requires a paid plan. Performance advisor also flagged unused indexes; keep them until representative workload confirms whether redundant.
- Code commit fd3e558a1ef7c180c34b945a4c0fee22d30c88df passed CI run 48938766241 and production deployment dpl_57sV8wgeqBPqtNM7G1v1hKGNZMxr was READY. Migration-only/index and documentation commits follow. No provider billing changed; Work remains disabled.
- Stage 05 remains OPEN: Owner device acceptance (login/logout, Mini App cookies, session revocation and recovery), coordinated rotation of previously shared gateway secret, leaked-password protection decision, security headers/CSP evaluation, backup and restore drill, data retention/deletion policy, older history pagination, durable bot/work jobs and load tests, operational alerts and release gate. Legal corpus and remaining service development retain their agreed later stages. This is not a full penetration test or a production-readiness certification.


## Stage 05.4 — Older history, browser hardening and scheduled reconciliation (2026-12-12)
- Migration 021 adds owner-scoped keyset pagination of older messages, 50 rows/page plus has_more, retaining archived read access and rejecting deleted/cross-account threads. Initial history still loads the latest 200 messages; older pages load on request with scroll anchoring. Loaded older messages are preserved during normal incremental sync and the full sync after an optimistic send. SQL rollback fixture: 107 messages returned as 50+50+7, ordered, nonoverlapping, and verified ownership, deletion and grants. Mobile rendering and large-history memory/latency acceptance remain pending.
- Vercel headers add HSTS (one year), restricted camera/geolocation/payment/USB permissions, self microphone, and CSP Report-Only. CSP is NOT enforced yet; validate Telegram WebView, browser, document export and KaTeX before enforcement. No remote CSP collector configured.
- API telemetry now includes allowlisted SSE error codes when an exception occurs after stream starts, including HTTP 200 responses. No raw exception text, tokens or prompts. External alert routing is still not configured.
- Migration 022 enables Supabase pg_cron and schedules yuristim-reconcile-stale-v1 every 5 minutes. It invokes existing settlement logic for running requests older than 20 minutes, up to 25 accounts per run, using nonblocking per-account advisory locks and counting failures. No AI provider calls/retries are issued. Unknown usage is recorded as stale_unknown_usage and reserved credits refunded under existing policy. SQL rollback test: 100 reserved credits returned, second run did not duplicate refund; direct public execution denied. Cron job active; scheduled execution history needs independent verification. This is reconciliation, NOT a durable AI work queue.
- Code commit 46c4f60b9214bccf3a4f6a286ee282a3067fcdaf passed CI 48948298544 and production deployment dpl_FQJ7LVPdPLpzgAaeoUYtjasuTZvq READY. Vercel production error/fatal log query for latest 50 minutes returned no groups; sample size unknown. Supabase warning-or-higher issue check completed across security/performance/health and reported one leaked-password-protection warning.
- Remaining: paid-plan-independent secret rotation coordination, backup/restore in isolated environment (never restore over live production for a drill), account deletion/financial retention policy and safe purge workflow, durable bot/work queue, global paid budget controls, alert destination, representative load testing, enforce CSP after compatibility tests, real device acceptance. No paid APIs or plans enabled, no actual accounts deleted, no production backup exported/restored. Stage 05 remains open.
