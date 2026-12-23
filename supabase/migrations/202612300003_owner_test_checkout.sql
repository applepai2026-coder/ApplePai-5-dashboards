create table if not exists applepai_ops.owner_test_checkout (
 sale text primary key references applepai_ops.salon_owners(sale) on delete cascade,
 link uuid not null unique default gen_random_uuid(),
 amount integer not null check (amount > 0),
 order_id text unique,
 payment_id text unique,
 paid_at timestamptz,
 review boolean not null default false,
 check ((payment_id is null) = (paid_at is null))
);
alter table applepai_ops.owner_test_checkout enable row level security;
revoke all on applepai_ops.owner_test_checkout from public, anon, authenticated;
