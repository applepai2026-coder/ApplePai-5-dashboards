# ApplePai operations

Only the four business dashboards use this backend. One company, one workspace. Never import sessionStorage samples. Supabase Auth verifies email accounts. A server-side membership binding pins a verified Auth UUID to one active business account. The initial owner is the confirmed APPLEPAI_ADMIN_EMAIL. All subsequent memberships must be added by Admin or approved after distributor invitation.

## Supabase schema

The private applepai_ops schema uses a versioned workspace, identities, ordered records keyed by collection and id, a media link register and an append-only revision audit. Each business record keeps its existing dashboard fields in JSONB. RLS denies browser table access. Only the server connects to PostgreSQL. The API filters by role and assignment and validates mutations inside a revision-locked transaction.

Users → distributor teams → partners and salon leads → assignments, visits, meetings and quotes. Approved quotes produce one invoice and one commission allocation. Verified receipts less refunds must equal the invoice amount before Admin confirmation. The distributor receives ₹10,000, retains ₹3,000 and transfers ₹7,000 for partner confirmation. A separately approved developer delivery releases ₹10,000. Transfers record external payments only.

## Cloudinary dynamic asset folders

- applepai/business/visits for partner evidence
- applepai/business/quotes for partner quotations
- applepai/business/projects for developer assets
- applepai/business/expenses for Admin expense proofs

Authenticated delivery only. Files use random identifiers. Store the Cloudinary HTTPS link once in media and link it to its business record by ID. No media payloads in Supabase. On demand the API checks current record visibility before retrieving a file. No public site, CRM preview, CMS images or sample credentials are migrated.

## Runtime setup

The browser session used for provisioning is separate from application sign-in. Set the following variables in ignored .env.local for development and in the hosting environment before building for production. Restart Vite after changing them. Never commit private values.

- VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY select the Supabase project. Use the public publishable key.
- DATABASE_URL is the server-only Supabase PostgreSQL transaction pooler URI with the password URL-encoded. Use a backend connection authorized for the private schema. The server disables prepared statements.
- CLOUDINARY_URL is the server-only connection string for the edrhskoy environment. This is the Test environment selected during provisioning.
- APPLEPAI_ADMIN_EMAIL must be the intended first Admin address. Verify this before activation.

Use Supabase email/password with email confirmation enabled. Confirm the owner account first, then sign in on /admin. An empty workspace only bootstraps the configured owner. Create or approve memberships with their exact email addresses. Share the appropriate dashboard link separately. Each user creates and confirms their own Supabase account and signs in on the correct dashboard. Login addresses remain bound to their Auth UUID. Editing a business profile does not change a Supabase login.

## Release verification

Run the Node tests including scripts/operations.test.js. In a test workspace verify all four logins, suspended users, team isolation, visit and quotation attachments, developer delivery files, expense proof downloads and stale-save conflicts. Refresh to see another user's changes. Confirm full receipts and mark paid as separate actions, then record the distributor transfer, partner transfer and confirmation. Approve delivery separately before developer payment. Use test references only.

This version serializes saves across one workspace. It does not send invitations, move money, manage secrets, or sync the public website. Secure uploads are limited to 3 MB per request and the expense form has a 1.5 MB limit. The credential preview and simulated security settings are excluded from live writes.
