alter table applepai_ops.salon_owners
 add column if not exists referral_code uuid not null default gen_random_uuid(),
 add column if not exists referred_by text references applepai_ops.salon_owners(sale);
create unique index if not exists owner_referral_code on applepai_ops.salon_owners(referral_code);
create index if not exists referred_by_sale on applepai_ops.salon_owners(referred_by);
create table if not exists applepai_ops.payout_details(
 member text primary key, details jsonb not null, updated_at timestamptz not null default now()
);
alter table applepai_ops.payout_details enable row level security;
revoke all on applepai_ops.payout_details from public,anon,authenticated;
