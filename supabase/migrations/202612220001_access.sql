begin;
create table if not exists applepai_ops.access_events (
  id bigint generated always as identity primary key,
  actor text not null,
  subject text not null,
  action text not null,
  session_id uuid,
  ends_sessions boolean not null default false,
  at timestamptz not null default clock_timestamp()
);
alter table applepai_ops.access_events enable row level security;
revoke all on applepai_ops.access_events from public, anon, authenticated;
create index if not exists ap_access_history on applepai_ops.access_events(subject,at desc);
create unique index if not exists ap_access_login on applepai_ops.access_events(session_id) where action='Signed in';
commit;
