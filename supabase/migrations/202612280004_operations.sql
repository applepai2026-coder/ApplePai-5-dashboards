begin;
set local lock_timeout='5s';
create table if not exists applepai_ops.recovery_points(
  day date primary key, captured timestamptz not null default now(),
  revision bigint not null, payload jsonb not null
);
alter table applepai_ops.recovery_points enable row level security;
revoke all on applepai_ops.recovery_points from public,anon,authenticated;

-- A single statement reads one MVCC snapshot. No Auth passwords, tokens or demo workspaces.
create or replace function applepai_ops.backup_business() returns void
language plpgsql security invoker set search_path='' as $$
declare today date := (now() at time zone 'Asia/Kolkata')::date;
begin
  insert into applepai_ops.recovery_points(day,revision,payload)
    select today,w.revision,jsonb_build_object('format',1,'preferences',w.preferences,
      'records',(select jsonb_agg(r) from applepai_ops.records r),
      'media',(select jsonb_agg(m) from applepai_ops.media m),
      'identities',(select jsonb_agg(i) from applepai_ops.identities i),
      'project_vault',(select jsonb_agg(v) from applepai_ops.project_vault v),
      'site_images',(select jsonb_agg(x) from applepai_ops.site_images x),
      'checkout',(select jsonb_agg(c) from applepai_ops.checkout c))
    from applepai_ops.workspace w where singleton
    on conflict(day) do nothing;
  if found then delete from applepai_ops.recovery_points where day<today-6; end if;
end $$;
revoke all on function applepai_ops.backup_business() from public,anon,authenticated;

-- Rehydrate a single day into temporary tables in the operator's session.
-- Never overwrite the current ledger, access controls or workspace revision.
create or replace function applepai_ops.stage_recovery(selected date) returns bigint
language plpgsql security invoker set search_path='' as $$
declare snapshot jsonb; k text; n bigint;
begin
  select payload into strict snapshot from applepai_ops.recovery_points where day=selected;
  if snapshot->>'format' is distinct from '1' then raise exception 'Unsupported recovery format'; end if;
  foreach k in array array['records','media','identities','project_vault','site_images','checkout'] loop
    execute format('create temp table %I (like applepai_ops.%I including indexes) on commit drop','restore_'||k,k);
    execute format('insert into pg_temp.%I select * from jsonb_populate_recordset(null::applepai_ops.%I,$1)','restore_'||k,k)
      using coalesce(nullif(snapshot->k,'null'::jsonb),'[]'::jsonb);
  end loop;
  select count(*) into n from pg_temp.restore_records;
  if n=0 or not exists(select from pg_temp.restore_records where kind='users' and body->>'role'='Admin' and body->>'status'='Active')
    then raise exception 'Incomplete recovery point'; end if;
  return n;
end $$;
revoke all on function applepai_ops.stage_recovery(date) from public,anon,authenticated;

create or replace function applepai_ops.watch_operations() returns void
language plpgsql security invoker set search_path='' as $$
declare issue text; recipient record; key_id text; changed boolean:=false;
begin
  for issue in
    select 'No business backup in 26 hours' where not exists(
      select from applepai_ops.recovery_points where captured>now()-interval '26 hours')
    union all select 'Scheduled message delayed' where exists(
      select from applepai_ops.records where kind='messages' and body->>'status'='Scheduled'
      and case when pg_input_is_valid(body->>'schedule','timestamp with time zone')
        then (body->>'schedule')::timestamptz < now()-interval '10 minutes' else false end)
    union all select 'Check scheduled job · '||j.jobname from cron.job j
      where j.jobname in ('applepai-business-dispatch','applepai-preview-cleanup','applepai-business-backup')
      and (not j.active or (select status from cron.job_run_details r where r.jobid=j.jobid order by runid desc limit 1)='failed')
    union all select 'Review database capacity' where pg_database_size(current_database())>400*1024*1024
    union all select 'Check realtime synchronization' where not exists(
      select from pg_trigger where tgrelid='applepai_ops.workspace'::regclass and tgname='applepai_workspace_changed' and tgenabled in ('O','A'))
  loop
    perform 1 from applepai_ops.workspace where singleton for update skip locked;
    if not found then return; end if;
    for recipient in select id from applepai_ops.records where kind='users' and body->>'role'='Admin' and body->>'status'='Active' loop
      key_id:='ops-'||jsonb_build_array((now() at time zone 'Asia/Kolkata')::date,recipient.id,issue)::text;
      insert into applepai_ops.records(kind,id,position,body)
        values('alerts',key_id,-1,jsonb_build_object('id',key_id,'recipient',recipient.id,'date',(now() at time zone 'Asia/Kolkata')::date,'text',issue,'page','Notifications'))
        on conflict do nothing;
      if found then changed:=true; end if;
    end loop;
  end loop;
  if changed then
    perform set_config('applepai.audience','admin',true);
    update applepai_ops.workspace set revision=revision+1 where singleton;
  end if;
end $$;
revoke all on function applepai_ops.watch_operations() from public,anon,authenticated;
select cron.schedule('applepai-business-backup','30 20 * * *','select applepai_ops.backup_business()');
select cron.schedule('applepai-monitor','*/15 * * * *','select applepai_ops.watch_operations()');
commit;
