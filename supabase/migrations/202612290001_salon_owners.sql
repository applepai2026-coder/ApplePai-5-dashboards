begin;
create table if not exists applepai_ops.salon_owners (
 sale text primary key,
 seller text not null,
 nonce uuid not null default gen_random_uuid(),
 expires_at timestamptz not null default now()+interval '7 days',
 owner_id uuid unique references auth.users(id) on delete restrict,
 email text,
 registered_at timestamptz,
 plan jsonb,
 approved_at timestamptz,
 approved_by text,
 requirements jsonb not null default '{}',
 images jsonb not null default '[]',
 tickets jsonb not null default '[]',
 setup_at timestamptz,
 confirmed_at timestamptz,
 verified_at timestamptz,
 verified_by text,
 sent_at timestamptz,
 challenge text,
 ticket_hash text,
 ticket_until timestamptz,
 ticket_uid uuid,
 ticket_email text,
 updated_at timestamptz not null default now(),
 check (approved_at is null or (owner_id is not null and plan is not null)),
 check (confirmed_at is null or setup_at is not null),
 check (verified_at is null or confirmed_at is not null)
);
alter table applepai_ops.salon_owners enable row level security;
revoke all on applepai_ops.salon_owners from public,anon,authenticated;
create unique index if not exists owner_ticket on applepai_ops.salon_owners(ticket_hash) where ticket_hash is not null;
create index if not exists owner_nonce on applepai_ops.salon_owners(nonce);
create unique index if not exists owner_email on applepai_ops.salon_owners(lower(email)) where email is not null;
commit;
