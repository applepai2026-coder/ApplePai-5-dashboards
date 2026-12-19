# Business access rollout

Apply 202612220001_access.sql after the operations and sync migrations, before deploying the API. It creates only private access history and indexes. Keep the table when rolling back code. The previous API does not enforce this phase's session cutoffs or MFA, so restrict access during a rollback. Never enable anonymous reads on the operations schema.

## Before release

* Require TOTP enrollment and verification support in Supabase Auth. Check the server connection can read auth.sessions, auth.mfa_factors and the identity and password-version fields of auth.users. Keep the service secret server-only. Disable public signups if the Supabase project is reserved for these staff accounts. Check provider rate limits and review the Auth logs for denied attempts.
* Validate in staging with disposable users. Test Admin enrollment and fresh sign-in, invalid codes, wrong-role denial, partner team isolation, resets, expiry, suspension and reactivation with another browser still open. Confirm old sessions remain denied and new credentials work. Confirm a reset does not remove a verified factor.
* Existing permanent passwords are unaffected. Temporary credentials without expiry must be reissued. Enroll the primary Admin personally on the first sign-in. Do not share the QR code or recovery secrets. Remove obsolete initial credential exports securely after verifying handoff.
* New access history starts at rollout. The session count is a count of Supabase session records after the latest ApplePai cutoff. It is not a count of online devices. Ending all sessions blocks previous sessions at the business API. Clients clear on the next access check. Supabase session records may remain until provider cleanup.

## Onboarding and recovery

Admin creates a user or approves a pending account. A distributor can submit a partner for approval and manage active partners on their own teams. Verify the recipient independently. Use Manage access to issue a 24-hour temporary password. Send the role dashboard link and credentials privately over separate channels. No email or SMS is automatically sent. Users sign in with their mobile number, change their password, and sign in again.

For forgotten passwords, verify the person's identity through a known contact channel before using Manage access. The primary Admin can be recovered by the project owner from a trusted private terminal with node --env-file=.env.local scripts/recover-admin.js. Never paste terminal output into chat or tickets. This requires the original production project, an existing active primary Admin, and an exact mobile match. It does not remove MFA. For a lost authenticator, independently verify the owner, reset the password and end sessions first, then have the authorized Supabase owner remove only the lost factor through Auth administration. Re-enroll immediately. Never edit auth tables directly.

Supabase Auth and PostgreSQL are separate services. If a password operation is interrupted or its response is lost, issue a fresh temporary password after checking the account. Do not assume the previous password still works.
