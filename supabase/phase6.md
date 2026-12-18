# ApplePai operations

Only the four business dashboards use this backend. One company, one workspace. Never import sessionStorage samples. Mobile usernames map to internal Supabase Auth aliases. Access requires the correct role, an active membership, a matching Auth UUID and a current password version. Only the server provisions accounts.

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
- SUPABASE_SECRET_KEY is a server-only Supabase secret for account administration. Do not use a VITE_ prefix.
- APPLEPAI_ADMIN_EMAIL is the initial administrator's contact address.

## First use

For an empty workspace put APPLEPAI_ADMIN_PHONE, APPLEPAI_DISTRIBUTOR_PHONE, APPLEPAI_PARTNER_PHONE and APPLEPAI_DEVELOPER_PHONE in the ignored .vercel/account-setup.env file. Supply the corresponding _NAME and _EMAIL contact fields where applicable. Use distinct Indian mobile numbers. Run the following locally with Node 22.

    node --env-file=.vercel/account-setup.env scripts/provision-business.js --prepare-only
    node --env-file=.env.local --env-file=.vercel/account-setup.env scripts/provision-business.js --initialize-empty-workspace

The script refuses a nonempty database. Existing teams require an explicit migration before moving from email login. The initial password handoff is in .env.initial-logins.csv and must be kept private. Remove it after secure distribution. Supabase Auth manages permanent passwords. Dashboard sign-in requires changing the temporary password. Admin can reset other active users and inspect their dashboards. Distributors can do the same for active marketing partners in teams they own. Access is read-only and logged. For an administrator who has lost access, use the project owner's recovery process.

## Release verification

Run the Node tests including scripts/operations.test.js. In a test workspace verify all four logins, suspended users, team isolation, visit and quotation attachments, developer delivery files, expense proof downloads and stale-save conflicts. Refresh to see another user's changes. Confirm full receipts and mark paid as separate actions, then record the distributor transfer, partner transfer and confirmation. Approve delivery separately before developer payment. Use test references only.

This version serializes saves across one workspace. It does not send invitations, move money, manage secrets, or sync the public website. Secure uploads are limited to 3 MB per request and the expense form has a 1.5 MB limit. The credential preview and simulated security settings are excluded from live writes.
