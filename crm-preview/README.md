# CRM Preview

The editable Salon CRM frontend lives here. It uses the original frontend lockfile and Tailwind configuration, separate from the business app. Builds do not require the old salon checkout.

Run commands from the parent project with Node 22.14 or newer.

- `npm ci` installs both dependency trees through the parent postinstall.
- `npm run dev` builds the embedded app once and starts the main Vite server. Run `npm run watch:crm` in another terminal while editing CRM files and reload the preview after a rebuild.
- `npm run typecheck --prefix crm-preview` checks the salon frontend.
- `npm run build` builds both apps. The generated directory `public/crm-preview/app/` is replaced on each CRM build. Keep source files here in `crm-preview/src/`.
- `node --test scripts/routing.test.js scripts/crm-preview.test.js` checks routing and bundled dashboard assets after a build.

The outer routes are `/crm-preview/admin`, `/crm-preview/manager`, `/crm-preview/staff` and `/crm-preview/client`. The internal frame uses a separate browser router rooted at `/crm-preview/app/`. Use React Router for navigation and crmPathname() for checks outside the router. The original public PWA files are retained for reference and excluded from the frame build.

## Local simulation

Open /crm-preview/client, select a service and book a future slot with Priyanka Patil at Bandra. Open /crm-preview/manager and /crm-preview/staff on the same origin to see the appointment. The staff demo represents Priyanka only. After recording a payment, the Bandra branch of /crm-preview/admin shows receipts on the collection date. Dashboard controls operate on fictional browser data.

The preview uses its own IndexedDB database, applepai-salon-preview-v1. Each browser profile and origin has independent records. Switching roles, reloading and opening another tab on the same origin retain changes. BroadcastChannel signals committed changes and the storage event provides a fallback. The app checks a generation identifier on transactions to prevent writes from stale screens after Reset Demo. Fresh data is dated in India time on initialization or reset. If no changes have been made the sample can refresh on a subsequent day.

- src/demo/seed.js owns the fictional records and automatic role identities.
- src/demo/database.js handles IndexedDB transactions, notifications and reset.
- src/demo/client.js and query.js provide the interface consumed by the existing React providers.
- src/demo/booking.js, operations.js and inventory.js implement the demo transactions.
- src/demo/storage.js scopes the original browser caches to the demo generation.
- The outer preview toolbar is in src/features/CRMPreview.jsx in the parent project.

The embedded document disallows service connections and external form submissions. Local pictures can be stored in the browser. Use fictional details and test images only. Real credentials, private documents, payments, messaging and production account operations are unavailable. Roles are for demonstration, and the preview shares a browser origin with the website. It must never be given production database access. The public gallery keeps lightweight snapshots. Try demo opens the interactive role, with ?view=mobile for a phone-sized frame on larger displays. Close Preview returns to the gallery.

For Vercel, use the parent project root, npm ci, npm run build and dist. Keep the nested CRM rewrite ahead of the business app fallback. Before publishing run npm run verify:crm from the parent project for type checking, a production build and the demo and routing suites. Engine tests use fake-indexeddb and the platform BroadcastChannel. They do not connect to a hosted salon.
