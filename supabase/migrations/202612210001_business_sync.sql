begin;
-- Only an opaque invalidation signal crosses the Realtime boundary.
create table if not exists public.applepai_sync (
  recipient uuid primary key references auth.users(id) on delete cascade,
  signal uuid not null default gen_random_uuid()
);
alter table public.applepai_sync enable row level security;
revoke all on public.applepai_sync from public, anon, authenticated;
grant select on public.applepai_sync to authenticated;
do $$
begin
  if not exists(select 1 from pg_policies where schemaname='public' and tablename='applepai_sync' and policyname='own_signal') then
    create policy own_signal on public.applepai_sync for select to authenticated
      using (recipient = (select auth.uid()));
  end if;
  if not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='applepai_sync') then
    alter publication supabase_realtime add table public.applepai_sync;
  end if;
end $$;

create or replace function applepai_ops.signal_changes() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  insert into public.applepai_sync(recipient)
    select user_id from applepai_ops.identities
    on conflict(recipient) do update set signal=gen_random_uuid();
  return new;
end $$;
revoke all on function applepai_ops.signal_changes() from public,anon,authenticated;
create or replace trigger applepai_workspace_changed after update of revision on applepai_ops.workspace
  for each row when (new.revision is distinct from old.revision)
  execute function applepai_ops.signal_changes();
insert into public.applepai_sync(recipient) select user_id from applepai_ops.identities on conflict do nothing;
commit;
