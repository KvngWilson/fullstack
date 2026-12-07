# Stabilization release runbook

This is a staged remediation, not a production certification. Use a staging clone, never a live financial database. The required migration order is 034, 035, 036 after 033. Migration 034 intentionally resets all existing onboarding progress and erases stored step payloads: plan a vendor re-verification campaign and audit old backups/logs for sensitive data. Do not restore unsanitized payloads into production. A provider account reference is manually verified through the admin API, not automatically validated against a provider. Do not enable payouts until that integration has been built and tested.

## Before deploying

1. Generate and commit the missing client lockfile (`bash scripts/bootstrap-lockfiles.sh` with registry access). Review npm resolutions and audits. Do not skip `npm ci`.
2. Provision disposable PostgreSQL, Redis and RabbitMQ instances and configure secrets; verify Easyship API version, paths and schemas against the provider account. No Easyship live requests were made during patch construction.
3. Run `bash scripts/verify-source.sh`, backend `npm run test:coverage`, client `npm run build`, `npm test`, and `npm run e2e:critical` against a working test stack. Update pre-existing tests for changed security/payment contracts. Test both a clean database and an upgrade with anonymized representative data.
4. Back up and verify restoration. Deploy DB migrations before the corresponding application patches. Never run migration 034 without a reviewed data retention and re-onboarding plan.
5. Set `ENFORCE_TEST_CSRF=true` for production-equivalent CSRF tests; run tenant and role denial scenarios with real users and sockets. Guest sockets are intentionally disabled.
6. Configure the payment providers in sandbox. Validate amount/currency/reference, replay, webhook delivery, timeout and order cancellation behavior. Stripe PaymentIntent UI confirmation is not implemented; refund execution is intentionally disabled. Production authenticated payment initiation defaults to disabled (`ENABLE_LIVE_PAYMENT_INITIATION`); this is not a global gate for every legacy/guest path, which must also be independently disabled or verified. Do not enable live payments without completing those flows and validating inventory reservations, reconciliation and notification delivery.

## Manual payout verification

An administrator verifies a vendor's account via the provider's own dashboard, then uses `POST /api/v1/vendors/applications/vendors/:vendorId/verify-payout` with `{ "providerReference": "acct_verified_reference" }`. This only records the administrator's assertion; it does not move funds. The vendor can then complete the payment step without supplying bank details. Do not submit raw banking credentials. Re-onboard suspended/incomplete vendors according to policy.

## Financial incident handling

`payment_initiation_guards` holds one guard per order. Ambiguous or failed provider calls intentionally block repeat initiation. Never delete the guard simply because the client timed out. Verify the actual provider outcome, payment record and order state, then obtain approval for an audited reconciliation before any guard repair. Financial idempotency records do not expire automatically. Establish a reviewed retention policy. Webhook events are recorded in `payment_webhook_inbox`; Bull retries failures. Run `npm run webhooks:replay` from server with database configuration after investigating pending events. Replays can repeat internal handling after process failure; settlement checks must stay idempotent. A complete transactional outbox for email, notifications and domain events is not implemented.

## Release decision

Release is blocked until registry lockfile generation, clean builds, migrations, full integration/E2E tests, third-party sandbox tests, penetration tests, restoration/rollback tests, and payment/refund/payout integrations pass. Vendor staff/fulfillment, product creation, promotions, reviews, returns, revenue analytics and provider-tokenized saved cards are still outstanding. Vendor operational endpoints are owner-scoped; they do not implement employee permissions or all CRUD workflows. Do not claim WCAG compliance or production readiness from static source checks.

Rollback code by reverting individual commits in reverse order; schema rollback is a separate DBA-reviewed operation. Migration 034's erased JSON is intentionally irreversible. Preserve the payment guard and inbox while reconciling in-flight operations.
