begin;
create schema if not exists applepai_preview;
revoke all on schema applepai_preview from public, anon, authenticated;
create table if not exists applepai_preview.sessions (
  month text not null check(month ~ '^[0-9]{4}-(0[1-9]|1[012])$'),
  visitor text not null,
  generation uuid not null default gen_random_uuid(),
  revision integer not null default 0,
  state jsonb not null default '{}',
  primary key(month,visitor)
);
create table if not exists applepai_preview.media (
  id uuid primary key, month text not null, visitor text not null,
  url text, foreign key(month,visitor) references applepai_preview.sessions(month,visitor)
);
create table if not exists applepai_preview.limits (
  bucket text primary key, expires timestamptz not null, hits int not null
);
create table if not exists applepai_ops.site_images (
  name text primary key, url text not null check(url like 'https://res.cloudinary.com/edrhskoy/image/upload/%')
);
alter table applepai_preview.sessions enable row level security;
alter table applepai_preview.media enable row level security;
alter table applepai_preview.limits enable row level security;
alter table applepai_ops.site_images enable row level security;
revoke all on all tables in schema applepai_preview from public, anon, authenticated;
revoke all on applepai_ops.site_images from public, anon, authenticated;
commit;
