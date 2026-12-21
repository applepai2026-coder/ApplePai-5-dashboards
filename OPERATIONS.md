# ApplePai operating guide

## Before customer launch
- Confirm commercial hosting in the ApplePai Vercel team. Hobby is for personal or non-commercial use under [Vercel terms](https://vercel.com/legal/terms). Check production and preview settings separately. Keep test deployments away from the customer database.
- Review [Supabase backups](https://supabase.com/docs/guides/platform/backups) and [Cloudinary plan limits](https://cloudinary.com/pricing). Daily application snapshots share the database failure domain. Arrange an independently encrypted off-site database export, Auth recovery, Cloudinary originals and key escrow. Run an isolated restoration before accepting customer data.
- App policy review requires the operator to approve business identity and support contact, privacy and deletion requests, enquiry retention, the demo retention window, QR setup and delivery terms, tax invoices, refund exceptions and support periods. Have the applicable terms reviewed before accepting orders. Keep Razorpay disabled until merchant and reconciliation checks are complete.
- Keep vault keys in a separate restricted secret manager with previous versions retained for restores. Never commit credentials, share them through notifications or put real customer data into demo workspaces. Rotate any exposed onboarding passwords.

## Access
Admin requires MFA and controls business records. Distributor access is limited to owned teams and managed partner recovery. Partners work on assigned sales. Developers access assigned project credentials only while submitted and before handover. Sign in again within 15 minutes for vault reads and writes, voluntary password changes and managed resets. Verify identity independently before issuing temporary credentials. Hand them over privately. Temporary credentials expire after 24 hours. Reset limits are three per target and twenty per operator per hour.
For primary Admin password recovery, the verified project owner runs `node --env-file=.env.local scripts/recover-admin.js` on a private terminal. This leaves MFA intact. MFA loss requires separate identity verification with the project owner. Revoke affected sessions and inspect the access history.

## Monitoring
Open Admin → Messages → Backups and scheduled jobs. Review stale backups, stalled messages, database growth, disabled signals and failed scheduled jobs. The monitor runs every 15 minutes and posts one alert per issue per Admin each day. A successful scheduled cleanup dispatch does not establish that Cloudinary deleted files. Check preview usage, HTTP results and Vercel function logs for persistent failures. Configure an independent uptime monitor and external incident delivery because an outage can silence the in-app monitor.
Daily snapshots run at 02:00 IST with seven calendar days of retention. Check capacity well before 400 MiB. Large snapshots increase database costs. Snapshots include operational records, settings, account mappings, encrypted vault rows, checkout references and media links. They omit live Auth users and sessions, audit and retry history, practice and demo data, and media binaries.

## Recovery drill
Use a private database operator session. Pause affected writes before any repair. Save current state separately and identify the affected day and IDs. Run the following in one transaction. Temporary tables disappear at commit or rollback.

```sql
begin;
select day, captured, revision from applepai_ops.recovery_points order by day desc;
select applepai_ops.stage_recovery((select max(day) from applepai_ops.recovery_points));
select kind,count(*) from pg_temp.restore_records group by kind;
select count(*) from pg_temp.restore_project_vault;
rollback;
```

For a specific incident replace the latest date with the last known good date. Compare staged and current records in an isolated environment. Reconcile bank references, payouts, permissions, current vault keys, active accounts and post-snapshot changes before applying a reviewed repair. Never replay payments. Hold the workspace row lock for repair, increment revision once, audit the change and verify role views before resuming writes. A Vercel rollback changes code only.

## Releases
Vercel runs npm run build and npm run check:release. A missing required production setting, exposed server secret, missing offline fallback, mismatched entry, broken role route or failed access and lifecycle test stops deployment. Keep schema changes backward compatible. The five PWAs check for updates on registration and after returning to a tab. Save work before selecting Reload. Other tabs are never reloaded by that action.
