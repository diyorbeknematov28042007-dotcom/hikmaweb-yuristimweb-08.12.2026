# Attachment and Live Voice — implementation gate (2026-12-13)

Owner requested real file/image attachment and analysis, and voice chat. This is the first implementation, not a release announcement. Stage 05 remains open; branch name does not change the approved stage plan.

## Phase A: private attachment foundation (this change)

- `server/attachments.js`: validated filename, UUID owner/object path, MIME/extension, byte/count limits, draft expiry, service-only signed upload/download/deletion helpers. Initial pilot: **5 MiB combined**, 3 files free / 10 Pro; this is deliberately stricter than the final 50 MB Pro target. Browser local text extraction remains unchanged. Signature validation is preliminary; actual decoding, image dimension limits, PDF/DOCX parsing and safety checks are required before provider execution.
- `server/multimodal-input.js`: native image content builders (JPEG, PNG, WebP) for Gemini GenerateContent and OpenAI Responses. No provider calls or billing changes. Free preview rejects uploads; paid model approval is required. Do not use this helper from an unauthenticated request or accept authorization flags supplied by a client.
- Tests are synthetic; no real file sent to Storage or AI.

Supabase Storage bucket `attachments` was confirmed absent on project Yuristimweb. Do not create a public bucket. Use the supported Storage API/Dashboard to create it as private, initially 5 MiB max, allow only the pilot MIME types. No direct SQL changes to storage.objects. Server grants one exact UUID path, no upsert. No generic client read/write/list policies, no public URLs, no service-role key to client.

## Phase B: manifest, API and UI (partially implemented)

2026-12-13 update: `docs/attachment-manifest.sql` is unapplied staging SQL (service-only manifest, atomic quota and expiry cleanup RPCs); `server/attachment-service.js` and `api/chat.js` implement authenticated administrator-only `attachment_reserve` and `attachment_confirm`, and bot-secret-protected `attachment_cleanup`. Both `ATTACHMENTS_CANARY_ENABLED` and `ATTACHMENTS_CLEANUP_ENABLED` must be explicitly true for upload; additionally Work must be enabled as paid OpenAI and the administrator must consent. Cleanup flag is separate so expiry cleanup can continue when new uploads are disabled. A confirmed file has passed preliminary signature/size checks only, not full parsing or provider analysis. Browser upload transport, isolated administrator upload-test dialog, and opt-in Cloudflare cleanup scheduling are now implemented in code. The dialog is intentionally not connected to chat generation. No production migration, bucket provisioning, Worker deployment or flag change has been made. `scripts/provision-attachments.mjs` creates/verifies the private bucket using the Storage SDK only with explicit operator confirmation and the exact project URL; it has not been executed. Do not enable the canary until bucket, SQL, cleanup scheduling, account lifecycle and real staging tests are verified.


1. Add service-only manifest with RLS, no anon/authenticated access, owner UUID, random attachment UUID, object path, original name, MIME, declared and verified sizes, state, timestamps, generation lease. Atomic per-user/global limits and unique request ID; retain pending records long enough for signed upload token expiry. Use DB clock and locks. Rate limit grants, enforce live session and enabled eligible model before issuing signed uploads. Current preview privacy screening is not sufficient for arbitrary images/documents, so keep uploads off in free preview.
2. Signed upload token expires after 2 hours. Draft lifetime 3 hours; do not issue within the last 2h05m. Browser uploads directly to private bucket, never sends large bodies through Vercel. Token must not be logged or persisted by browser. Use standard upload pilot then resumable for larger files. Review actual SDK v2.49.4 behavior and CSP connect-src for exact project endpoint. Verify actual upload size and type; reject mismatched contents, malformed files, decompression bombs and over-limit dimensions. Use existing document extraction for supported text docs; scanned PDFs require bounded rendering or a verified multimodal PDF path.
3. Generation accepts only attachment IDs, authorizes ownership/session, atomically claims ready records, reserves model-specific image tokens and credits before provider call. No request-supplied provider URL; raw bytes and base64 never written to chat history, telemetry, checkpoints or search. Persist non-sensitive attachment display metadata only. Regeneration must explicitly reattach if expired. Consume or release lease safely on errors; no auto-replay after ambiguous provider usage. Prevent queue from accepting unsupported attachment IDs.
4. Cleanup job claims expired records, deletes objects through Storage API, marks completion only after successful delete; retry failures. Do not delete until signed token has expired and generation lease is released. Account deletion/logout/revocation and orphan cleanup tested. Review backups/retention. No public enable before cleanup consumer confirmed.
5. Frontend file/preview/progress/cancel/remove, accessible localized states, mobile file picker and Web/Mini App tests. Existing text-only API, queue, export, microphone and modes unchanged until gates pass.

## Phase C: Live Voice (not implemented)

Keep existing voice input and read aloud. Add explicit separate live session with opt-in and clear listening/speaking/stopped states. Validate available Gemini Live model and actual supported free quota using a non-private test; never assume model ID or pricing. Verify ephemeral auth token or server-side relay support. Short session limit, admission/rate budget, cancellation, interruption, audio resampling/playback, reconnect handling; no recording retention by default, user-controlled transcripts. Do not send legal case facts or private conversations through free-preview provider. Preserve native microphone permission, use WSS, no raw permanent key to frontend. Test Safari and Telegram Mini App microphone behavior separately. Enable only after provider and privacy gates.

## Release gates

- Confirm private bucket configuration, role access, cross-account denial and object lifecycle in staging.
- Test actual provider vision support and token accounting for configured model.
- Work stays disabled until existing paid release and billing gates are satisfied.
- No Local Store, vector corpus or new paid service enabled.
- Do not imply that these helpers make uploads, image analysis or Live Voice available in the production UI.
