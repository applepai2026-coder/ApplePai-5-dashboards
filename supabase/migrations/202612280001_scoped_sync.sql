begin;
set local lock_timeout='4s';
-- Signals contain no business data. Unclassified or older writers still
-- invalidate every identity, including for permission and preference changes.
create or replace function applepai_ops.signal_changes() returns trigger
language plpgsql security definer set search_path='' as $$
declare
  audience text := current_setting('applepai.audience',true);
begin
  if old.preferences is distinct from new.preferences
    or audience is null or audience not in ('sales','development','admin') then
    audience := 'all';
  end if;
  insert into public.applepai_sync(recipient)
    select i.user_id from applepai_ops.identities i
    left join applepai_ops.records r on r.id=i.member_id and r.kind in ('users','partners')
    where audience='all' or r.id is null
      or r.body->>'role'='Admin'
      or (audience='sales' and (r.kind='partners' or r.body->>'role'='Distributor'))
      or (audience='development' and r.body->>'role'='Developer')
    on conflict(recipient) do update set signal=gen_random_uuid();
  return new;
end $$;
revoke all on function applepai_ops.signal_changes() from public,anon,authenticated;
create index if not exists ap_record_cursor on applepai_ops.records(position,id,kind);
create index if not exists ap_expense_claimant on applepai_ops.records((body->>'claimant')) where kind='expenses';
create index if not exists ap_payment_recipient on applepai_ops.records((body->>'payee')) where kind='payouts';
create index if not exists ap_payment_item on applepai_ops.records((body->>'item')) where kind='payouts';
commit;
