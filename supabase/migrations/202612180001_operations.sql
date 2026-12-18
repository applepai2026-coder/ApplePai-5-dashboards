begin;
create schema if not exists applepai_ops;
create table if not exists applepai_ops.workspace (
  singleton boolean primary key default true check(singleton),
  revision bigint not null default 0,
  preferences jsonb not null default '{}'
);
insert into applepai_ops.workspace(singleton) values(true) on conflict do nothing;
create table if not exists applepai_ops.records (
  kind text not null check(kind in ('users','teams','partners','leads','tasks','meetings','visits','deals','payments','history','alerts','projects','notices','enquiries','invoices','receipts','requests','payouts','adjustments','expenses','messages','logs')),
  id text not null,
  body jsonb not null check(jsonb_typeof(body)='object' and body->>'id'=id),
  position integer not null,
  primary key(kind,id)
);
create unique index if not exists ap_email on applepai_ops.records(lower(body->>'email')) where kind in ('users','partners');
create unique index if not exists ap_sale on applepai_ops.records((body->>'lead')) where kind='deals' and body->>'status' in ('Pending','Approved');
create unique index if not exists ap_assignment on applepai_ops.records((body->>'lead')) where kind='tasks' and body->>'status' in ('Assigned','Accepted','In progress');
create unique index if not exists ap_receipt on applepai_ops.records((body->>'reference')) where kind='receipts' and body->>'status'<>'Rejected';
create unique index if not exists ap_project on applepai_ops.records((body->>'sale')) where kind='projects';
create unique index if not exists ap_allocation on applepai_ops.records((body->>'sale')) where kind='payments';
create table if not exists applepai_ops.identities (
  user_id uuid primary key references auth.users(id) on delete cascade,
  member_id text unique not null
);
create table if not exists applepai_ops.media (
  id uuid primary key, owner_id uuid not null references auth.users(id),
  folder text not null check(folder in ('visits','quotes','projects','expenses')),
  url text unique not null check(url like 'https://res.cloudinary.com/edrhskoy/%/authenticated/%')
);
create table if not exists applepai_ops.audit (
  revision bigint primary key, actor uuid not null, action text not null, at timestamptz not null default now()
);
alter table applepai_ops.workspace enable row level security;
alter table applepai_ops.records enable row level security;
alter table applepai_ops.identities enable row level security;
alter table applepai_ops.media enable row level security;
alter table applepai_ops.audit enable row level security;
revoke all on schema applepai_ops from public, anon, authenticated;
revoke all on all tables in schema applepai_ops from public, anon, authenticated;
commit;
