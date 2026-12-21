# ApplePai salon owner rollout

The public host serves /owner. Each approved quote binds one seller and one unique owner email. A seven-day invitation opens the registration form. The named seller can reopen the invitation action after expiry to renew it. Never post the link publicly. Only use the owner's own email address.

## Email activation

1. In Supabase Auth for the correct project, configure a verified SMTP sender, its credentials and suitable rate limits. Keep SMTP passwords in Supabase. Email sign-in, email confirmations and signup for the initial OTP must be enabled. Existing business logins still require a separate, active identity.
2. In Authentication → Email Templates, use the following HTML for both **Confirm signup** and **Magic Link**. This app uses signInWithOtp for both registration and password recovery. Recovery requests cannot create accounts. Retain any required branding and test delivery with a controlled mailbox.

```html
<h2>ApplePai salon owner verification</h2>
<p>Enter this code on the ApplePai page where you requested it.</p>
<p style="font-size:28px;font-weight:bold;letter-spacing:4px">{{ .Token }}</p>
<p>The code is valid for up to 10 minutes. Never share it. If you did not request this, ignore this email.</p>
```

3. Set Supabase OTP expiry to 600 seconds. Set the server-only Vercel variable APPLEPAI_OWNER_EMAIL_READY=true and redeploy the target project. Leave live checkout disabled. Test registration, resend, password reset, sign-out and rejection of a used link.
4. After activation, run supabase/activate-owner-invitations.sql on the intended project to opt in previously approved unpaid sales. It rotates unused checkout URLs for these sales. It excludes sales with receipts or a gateway order. New approvals already use the portal.

## Business checks

- Owner chooses a branch range and domain term. Admin opens Owner details & handover in Sales or Finance to confirm that exact plan at ₹60,000. No online payment can start before confirmation. Manual bank receipt verification remains an Admin task.
- Owner uploads private salon images under applepai/business/owners/{auth-user-id}. Supabase stores links only. Admin can retrieve the brief and short-lived image links under owner details.
- After a paid, completed build, Admin provides four HTTPS links and the actual domain expiry. The assigned seller records setup. Owner confirms in Delivery. Admin calls the owner and records verification. The payment ledger then permits the applicable marketing shares. Manual payouts still require transfer evidence.
- Owner support requests appear in the same owner details. Forward an issue to Development after checking the description and, after free support, agreeing on the quote. No automatic charge is made.
- Include the private salon_owners table in restricted database backups. Do not export OTP tickets, invitations or customer briefs to public logs.
