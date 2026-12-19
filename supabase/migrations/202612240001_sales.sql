begin;
create table if not exists applepai_ops.checkout(
 sale text primary key, link uuid not null unique default gen_random_uuid(),
 order_id text unique, payment_id text unique, paid_at timestamptz, created_at timestamptz not null default now()
);
create table if not exists applepai_ops.project_vault(
 project text primary key, payload text not null, requested boolean not null default false,
 author uuid not null, changed timestamptz not null default now()
);
alter table applepai_ops.checkout enable row level security;
alter table applepai_ops.project_vault enable row level security;
revoke all on applepai_ops.checkout,applepai_ops.project_vault from public,anon,authenticated;
commit;
