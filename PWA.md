# ApplePai installations

Open /install on the public host. Choose one application, then confirm installation in a supported browser. Repeat for each app. On iPhone, open the selected URL in Safari and use Share → Add to Home Screen. Install using the final production URLs, as localhost installations remain bound to the development server.

| App | Production example | Local development |
| --- | --- | --- |
| ApplePai | https://domain.com/ | http://localhost:5173/ |
| Admin | https://admin.domain.com/admin | http://admin.localhost:5173/admin |
| Distributor | https://distributor.domain.com/distributor | http://distributor.localhost:5173/distributor |
| Partner | https://partner.domain.com/partner | http://partner.localhost:5173/partner |
| Developer | https://developer.domain.com/developer | http://developer.localhost:5173/developer |

## Vercel

Deploy the folder containing vercel.json and package-lock.json as a Vite project. Use the project root, npm run build and dist. No environment settings are required for the default deployment. Open /install on the assigned production URL to choose an app. All five share the current host and use distinct manifest IDs and launch paths. Branch and commit previews stay on the preview URL.

To keep five separate hostnames, assign five available *.vercel.app names to the same production deployment. Use the exact assigned names in the Production environment variables below and redeploy. These are examples only. Use hostnames without schemes, ports, paths or trailing slashes.

    VITE_PUBLIC_HOST=applepai.vercel.app
    VITE_ADMIN_HOST=admin-applepai.vercel.app
    VITE_DISTRIBUTOR_HOST=distributor-applepai.vercel.app
    VITE_PARTNER_HOST=partner-applepai.vercel.app
    VITE_DEVELOPER_HOST=developer-applepai.vercel.app

Only the five configured names use this mapping. Missing or duplicate entries fall back to the shared URL. Choose your final URLs before installation because changing origins changes installed app identities and browser storage. Do not put secrets in VITE_ variables. Run `node --test scripts/routing.test.js` to verify routing and manifests.

Vercel provides generated domains. Its Hobby plan is for personal, non-commercial use. Review [Vercel pricing](https://vercel.com/pricing) before business use.

## Custom domain hosting

1. Add the apex domain and four subdomains to the same hosting project. Configure DNS using the provider's records and enable HTTPS for every host. Preserve the requested hostname.
2. Run `npm run build`. Serve the same `dist` directory at the root of every host. The app infers the apex from these prefixes. For a custom base hostname, set `VITE_PUBLIC_HOST` to the bare hostname before building, without a scheme, port or path.
3. Serve real files first. Rewrite unmatched page requests to /index.html internally, preserving the URL. Serve /sw.js as JavaScript with revalidation, /apps/*/app.webmanifest as application/manifest+json, and the icon files as image/png. Allow same-origin workers and manifests.
4. Test each link on HTTPS in a fresh browser profile. Check the manifest, service worker and icon, install each, then relaunch and verify its own starting route. Each dashboard uses its own path scope. The public app uses the root scope. The service worker provides a reconnect page when navigation fails offline.

## Preview data

Apps on the same hostname share browser storage. Each separate hostname has its own browser storage. Demo records, settings and session data do not sync across hosts. Admin's embedded read-only previews continue using the admin tab's data. Subdomains do not enforce permissions. Use authenticated backend access and role checks before deploying real business data.

## Icons

The PNG files are already included. To regenerate with the current mark, run `python scripts/pwa-icons.py` from the project root on Windows with Pillow and Segoe UI Bold installed. The drawing uses the path coordinates of public/mark.svg. Update those coordinates if the logo changes.
