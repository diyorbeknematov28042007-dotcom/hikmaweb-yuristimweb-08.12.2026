# Yuristim — Stage 01 Authentication

Status: Stage 01.1 Authentication UX & Design implementation pushed; final Owner acceptance remains open. Stage 02 is not started.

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
