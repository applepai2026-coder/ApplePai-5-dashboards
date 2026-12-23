# Phase 01 · Razorpay testing

Live payments stay disabled. The applepai2026 production project allows only a simulated checkout for authenticated owners with approved, unpaid plans. Apply 202612300003_owner_test_checkout.sql and configure the applepai_owner_test JSON secret in Supabase Vault with test credentials and a dedicated webhook secret. Removing that secret disables simulation. Test results are stored in owner_test_checkout, separate from real financial records. The production test webhook targets /api/checkout on the public origin. Never use customer details or transfer real funds during testing.

## Local test checkout

1. Generate **test** keys in the [Razorpay dashboard](https://dashboard.razorpay.com/). Use a private editor to save the two values in the ignored file `.env.razorpay-test` at the project root. Use Node 22 and installed project dependencies.
2. Run `npm run payments:test`. Open one of the three URLs printed in the terminal. They use localhost and a fresh in-memory database. Stop with Ctrl+C to discard local data. Provider test history remains in Razorpay.
3. Verify the TEST MODE banner and ₹60,000 amount. Use Razorpay’s [mock net banking page](https://razorpay.com/docs/payments/payment-gateway/web-integration/standard/integration-steps/) to fail a payment, retry and succeed. Where supported, use `failure@razorpay` and `success@razorpay`. Never enter real card or bank information.
4. Check the test payment ID in the provider dashboard, reload the page, download the marked test receipt and confirm that paying again is unavailable. Close a checkout and retry on a different link. An authorized payment must remain pending until captured.
5. The local runner uses callbacks and server-side payment lookup. No public webhook or dashboard accounts are exposed. For offline checks after building, run `node scripts/payment-sandbox.mjs --check` with PLAYWRIGHT_PATH pointing to Playwright to simulate three full browser checkouts.

```dotenv
RAZORPAY_KEY_ID=
RAZORPAY_KEY_SECRET=
```

## Hosted test environment

Use a dedicated protected preview with a separate migrated Supabase project, test accounts, independent vault key and isolated media. Never clone real records. Configure the test project reference in APPLEPAI_TEST_PROJECT, its matching VITE_SUPABASE_URL, database connection and all related authentication settings. Use a direct Supabase host or its project-qualified pooler username. Do not reuse production hosts or jobs targeting production. Scope all test settings to staging only.

Set APPLEPAI_PAYMENT_MODE=test, APPLEPAI_CHECKOUT_ENABLED=true and server-only RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET and RAZORPAY_WEBHOOK_SECRET. Use distinct secrets. Configure a [test webhook](https://razorpay.com/docs/webhooks/setup-edit-payments/) on the staging origin at /api/checkout. Ensure Razorpay can reach that route and keep the other routes protected. Subscribe to payment.captured, order.paid, payment.failed, refund.created, refund.processed and payment.dispute.created. Select automatic capture in the test account. Practice mode stays offline.

- Verify the signed events and provider payment lookup, repeated delivery, lost browser callback, wrong signature, failed retry and a single verified receipt. Failed events never establish success. Refresh to retrieve payment status.
- Verify all six combinations of Admin, Distributor or Partner marketing with Admin or Developer delivery. Only Admin confirmation of the full verified invoice unlocks marketing commission. Development fees depend on approved completion. Do not execute bank transfers.
- Refund and dispute events freeze marketing eligibility and flag the invoice. Inspect the gateway history and reconcile any prior payout or reversal manually. Holds do not automatically release. Escalate for reviewed reconciliation before restoring eligibility. The app does not initiate refunds.
- Disable checkout after testing. Never promote the test database or keys. A live release requires separate merchant approval, production keys, webhook checks, explicit live mode and the enable switch. No live activation is part of Phase 01.


## Signed local payment replay

Run `node scripts/replay-payment.mjs pay_TEST_ID` with a captured ₹60,000 Razorpay test payment ID. The script reads the order and payment from the test account and creates signed events locally with a temporary secret. It exercises the HTTP handler in memory, rejects invalid signatures and checks duplicate deliveries, role eligibility and a dispute hold. Set PLAYWRIGHT_PATH to an installed Playwright module to also check the four compiled dashboards at phone and desktop widths after running the sandbox build. No provider webhook is registered or delivered by this script.
