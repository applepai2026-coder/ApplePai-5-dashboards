begin;
alter table applepai_ops.salon_owners
 add column if not exists notifications jsonb not null default '[]',
 add column if not exists visit jsonb,
 add column if not exists read_at timestamptz,
 add column if not exists activity_at timestamptz;
create table if not exists applepai_ops.owner_pricing (
 singleton boolean primary key default true check(singleton),
 rates jsonb not null default '{"domain":[800,1200,3000],"large":20000}',
 changed_at timestamptz not null default now()
);
alter table applepai_ops.owner_pricing enable row level security;
revoke all on applepai_ops.owner_pricing from public, anon, authenticated;
insert into applepai_ops.owner_pricing(singleton) values(true) on conflict do nothing;
commit;
