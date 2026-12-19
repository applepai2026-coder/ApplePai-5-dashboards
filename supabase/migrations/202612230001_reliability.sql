begin;
-- A receipt is committed with its write. No snapshots, credentials or file contents.
create table if not exists applepai_ops.write_receipts (
  actor uuid not null references auth.users(id) on delete cascade,
  request_id uuid not null,
  fingerprint text not null,
  revision bigint not null,
  media_id uuid references applepai_ops.media(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key(actor,request_id)
);
alter table applepai_ops.write_receipts enable row level security;
revoke all on applepai_ops.write_receipts from public,anon,authenticated;
create index if not exists ap_receipt_age on applepai_ops.write_receipts(created_at);
create index if not exists ap_receipt_media on applepai_ops.write_receipts(media_id) where media_id is not null;
create index if not exists ap_team_scope on applepai_ops.records((body->>'team'),kind);
create index if not exists ap_partner_scope on applepai_ops.records((body->>'partner'),kind);
create index if not exists ap_project_scope on applepai_ops.records((body->>'developer'),kind) where kind in ('projects','notices');
create index if not exists ap_team_owner on applepai_ops.records((body->>'distributor')) where kind='teams';
create index if not exists ap_alert_scope on applepai_ops.records((body->>'recipient')) where kind='alerts';
create index if not exists ap_access_cutoff on applepai_ops.access_events(subject,at desc) where ends_sessions;
commit;
