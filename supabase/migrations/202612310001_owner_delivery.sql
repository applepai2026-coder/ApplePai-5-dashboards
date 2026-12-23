alter table applepai_ops.salon_owners
  add column if not exists profile jsonb,
  add column if not exists ui_request jsonb;
alter table applepai_ops.owner_test_checkout
  add column if not exists stage integer not null default 0 check(stage between 0 and 6),
  add column if not exists accepted_at timestamptz,
  add column if not exists reports jsonb not null default '[]';
