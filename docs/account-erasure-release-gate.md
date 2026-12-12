# Account erasure — release gate (Stage 05.14)
Current feature: authenticated request recording and withdrawal only. No automatic purge, account lock, approval endpoint, or promised review deadline. A request is not consent for an administrator to delete records outside the approved workflow.

## Decisions required before permanent deletion
- Owner must approve retention periods and legal/accounting basis for paid financial records, dispute handling, security audit records, backups, third-party processors, and deletion-request evidence. Obtain appropriate legal review before public release. No retention period is assumed here.
- Define a user-facing privacy notice, request-processing deadline, review ownership, support/escalation channel, and how the user is informed of completion or exceptions.
- Define treatment of unspent purchased credits, active subscriptions and refunds; do not silently forfeit paid entitlements.
- Define re-registration and weekly free-credit abuse controls using the minimum necessary data with documented expiry. Do not permanently retain identifiers by default.

## Technical gate
1. Recent reauthentication, explicit destructive confirmation, and owner-scoped request ID.
2. Atomically enter an account deletion state; block new login, AI admission, bot/workspace enqueue, payments and other writes. Handle already admitted tasks and settle reservations.
3. Inspect all dependent data, Storage objects, linked services, backup scope and mandatory financial retention. Do not rely only on FK cascades.
4. Revoke all sessions; use supported Supabase Auth admin deletion with idempotent, auditable recovery of partial failures. Never automatically retry an ambiguous destructive operation without checking actual state.
5. Verify data erasure/required retained records, external processors and backup expiry separately. Ensure no usable old session survives. Test with isolated synthetic accounts before release.
6. Record minimal completion evidence according to approved retention rules and communicate actual result.

No real account has been deleted. Production backup and isolated recovery are still outstanding. Review requests are stored privately; an administrator review/processing workflow is not yet available. Stage 05 cannot be marked fully accepted until these gates are resolved.
