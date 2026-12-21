# ApplePai Phase 05 launch checklist

**Decision — hold real onboarding until the open checks below are signed off.** This was a scoped verification run. Razorpay remains off.

## Evidence from this run

- [x] 136 automated tests passed, including role permissions, simultaneous writes, sales, delivery, credential access, reversals, manual payouts and the six combinations of marketing and development ownership. No funds moved.
- [x] 27 Chromium layout checks passed against the local production build at 390, 820 and 1440 pixels. Coverage included the public site, four business dashboards and all four CRM Preview roles. Business data was simulated. Separate browser contexts ran concurrently.
- [x] Four temporary Supabase Auth accounts signed in concurrently without membership in the live workspace. Role fixtures used temporary database tables. The latest recovery point staged successfully without replacing live data.
- [x] A private Cloudinary upload and signed download matched byte for byte. The test file and all four temporary accounts were removed. Temporary tables expired at transaction end. Existing customer and practice records were left intact.
- [x] All five PWA manifests, simulated worker updates, update acceptance and offline fallback passed locally. Switching the local server to the prior build loaded all five entries. No production rollback was executed.

## Before onboarding

- [ ] Confirm commercial hosting eligibility, privacy and sales terms, external monitoring and independent encrypted backups. Follow [operations](OPERATIONS.md).
- [ ] Restore an independent backup to an isolated instance and reconcile balances, identities, vault access and media references. Drill a hosting rollback in staging. Record recovery time and the exact known-good release. The pre-Phase 05 release is [eaf7ac2](https://vercel.com/applepai2026-6387/applepai2026/8sGVCKJFqZueSvaBLSkWbqkkn9Bo).
- [ ] With controlled role memberships, verify enquiry through assignment, conversion, payment reconciliation, commission, delivery, handover and support across real devices. Check competing edits, restricted downloads, session termination and cleanup. Record outcomes without secrets or customer details.
- [ ] Install the five PWAs on target devices, update with work in progress, check offline recovery, then verify small phone, tablet and desktop layouts.
- [ ] Record release owner, commit, deployment status and sign-off. Keep online payments disabled until merchant readiness, payment verification and explicit activation approval.

## Repeatable checks

Run the following from the repository root with Playwright and its Chromium browser available. Set PLAYWRIGHT_PATH to the absolute Playwright module path if installed separately. Replace PREVIOUS_BUILD with a known-good build directory.

```
npm run build
npm run check:release
node --test --test-concurrency=3 scripts/*.test.js crm-preview/demo.test.js
node scripts/launch-browser.mjs dist
node scripts/launch-pwa.mjs dist PREVIOUS_BUILD
```

Only an authorized operator should run `node --env-file=.env.local scripts/launch-services.mjs --temporary` against the intended services. It writes disposable accounts and media. Verify cleanup output and investigate any interruption using the run identifier. Never commit local settings.
