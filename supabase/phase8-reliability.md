# Phase 08.2 rollout

Apply 202612230001_reliability.sql after the access migration and before publishing the new server. The migration adds indexes and a private receipt table. Test on staging first and schedule the indexes for a quiet period because creating them can briefly block writes. Keep the schema when rolling back application code.

## Save and retry behavior

* Current clients send a new request ID per save or upload. Retries reuse the same ID and payload. The server checks the active member, verified session, role and MFA before looking up a receipt. Reusing an ID for different content fails. Old clients can still use the previous protocol without receipt protection.
* Receipts contain a fingerprint, account ID, revision, timestamp and optional media ID. The API opportunistically removes batches older than seven days. The browser offers a manual retry for ten minutes after a network failure. After cancellation, reload or timeout, check the latest activity before starting a new submission. A new form submission is a separate operation.
* No automatic replay of password changes, account administration or month deletion. Changes are not queued for offline submission. Draft protection during a save does not guarantee recovery after closing the tab.
* Cloudinary uploads use stable asset IDs on retries and authenticated delivery. A failed transaction after an external upload can still leave an unlinked file. Review such assets before removing them.
* Role reads are scoped in SQL and checked again in application code. An unchanged refresh skips record loading after access checks. Admin reads and cross-record saves still use a full workspace snapshot. The shared write lock protects financial and assignment invariants.

## Release checks

Run node --test scripts/*.test.js crm-preview/demo.test.js and the production build. In an isolated workspace, verify two tabs saving unrelated changes, a same-record conflict, an interrupted receipt submission and a retried upload. Confirm one business entry, one audit event and one media link for each applicable operation. Verify suspension still blocks a refresh with an unchanged revision. Confirm another role cannot see the record through search, inspection or downloads.
