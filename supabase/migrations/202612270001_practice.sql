create table if not exists applepai_ops.practice (
  name text primary key,
  members jsonb not null,
  state jsonb not null,
  updated_at timestamptz not null default now()
);
alter table applepai_ops.practice enable row level security;
revoke all on applepai_ops.practice from public,anon,authenticated;
