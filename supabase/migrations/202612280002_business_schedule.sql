begin;
set local lock_timeout='4s';
create extension if not exists pg_cron;
create or replace function applepai_ops.dispatch_business()
returns integer language plpgsql security invoker set search_path='' as $$
declare
  stamp timestamptz := now();
  localtime_ist timestamp := stamp at time zone 'Asia/Kolkata';
  today text := localtime_ist::date::text;
  n integer := 0;
  pos integer;
  recipients jsonb;
  m record;
  item record;
  target text;
  key_id text;
begin
  -- Serialize with business saves. A busy run can be retried next minute.
  perform 1 from applepai_ops.workspace where singleton for update skip locked;
  if not found then return 0; end if;
  select coalesce(min(position),0) into pos from applepai_ops.records;
  for m in select id,body from applepai_ops.records where kind='messages'
    and body->>'status'='Scheduled'
    and case when coalesce(body->>'schedule','')='' then true
      when pg_input_is_valid(body->>'schedule','timestamp with time zone')
      then (body->>'schedule')::timestamptz<=stamp else false end
    order by position desc limit 100
  loop
    recipients:='[]';
    for item in select id,body->>'role' as role from applepai_ops.records
      where kind in ('partners','users') and body->>'status'='Active'
      and (body->>'role' in ('Developer','Distributor','Admin') or kind='partners')
      and (m.body->'recipients') ? id
    loop
      recipients:=recipients||jsonb_build_array(item.id);
      target:=case when item.role='Developer' then 'notices' else 'alerts' end;
      key_id:='message-'||jsonb_build_array(m.id,item.id)::text;
      pos:=pos-1;
      insert into applepai_ops.records(kind,id,position,body)
        values(target,key_id,pos,jsonb_build_object('id',key_id,'date',today,'text',concat(m.body->>'title',' · ',m.body->>'body')) ||
          case when target='alerts' then jsonb_build_object('recipient',item.id,'page','Notifications')
          else jsonb_build_object('developer',item.id) end)
        on conflict(kind,id) do nothing;
    end loop;
    update applepai_ops.records set body=body||jsonb_build_object('recipients',recipients)||
      case when recipients='[]' then '{"status":"Cancelled"}'::jsonb
      else jsonb_build_object('status','Delivered','deliveredAt',stamp) end
      where kind='messages' and id=m.id;
    n:=n+1;
  end loop;

  -- Catch up later in the day after downtime. Only current assignees are notified.
  if localtime_ist::time >= time '08:00' and extract(minute from localtime_ist)::integer%15=0 then
    for item in
      with due as (
        select r.kind,r.id,r.body->>'partner' as who,r.body->>'team' as team,
          case when r.kind='tasks' then 'Assignment due today' else 'Meeting today · '||coalesce(r.body->>'time','') end
          ||' · '||(l.body->>'name') as label
        from applepai_ops.records r join applepai_ops.records l on l.kind='leads' and l.id=r.body->>'lead'
        where r.body->>'date'=today and l.body->>'rejectedAt' is null and (l.body->>'team') is not distinct from (r.body->>'team')
          and ((r.kind='tasks' and r.body->>'status' in ('Assigned','Accepted','In progress'))
            or (r.kind='meetings' and r.body->>'status' in ('Scheduled','Confirmed','Proposed')))
        union all
        select kind,id,body->>'developer',null,'Delivery due today · '||(body->>'name')
          from applepai_ops.records where kind='projects' and body->>'due'=today
          and body->>'status' in ('New assignment','In progress','Revision requested','Revision required')
        union all
        select 'bug',b->>'id',p.body->>'developer',null,'Bug fix due today · '||(p.body->>'name')||' · '||(b->>'title')
          from (select body from applepai_ops.records where kind='projects' and body->>'status'<>'Cancelled') p,
          lateral jsonb_array_elements(p.body->'bugs') b where b->>'due'=today and b->>'fixedAt' is null
      )
      select due.*,u.body->>'role' as role from due join applepai_ops.records u on u.id=due.who
        and u.body->>'status'='Active' and coalesce(u.body->>'reminders','true')<>'false'
        and ((u.kind='users' and u.body->>'role' in ('Developer','Admin') and due.kind in ('projects','bug'))
          or (u.kind='users' and u.body->>'role'='Admin' and due.kind='meetings')
          or (u.kind='partners' and u.body->>'team'=due.team)
          or (u.kind='users' and u.body->>'role'='Distributor' and exists(
            select from applepai_ops.records t where t.kind='teams' and t.id=due.team and t.body->>'distributor'=u.id)))
    loop
      target:=case when item.role='Developer' then 'notices' else 'alerts' end;
      key_id:='due-'||jsonb_build_array(today,item.kind,item.id,item.who)::text;
      pos:=pos-1;
      insert into applepai_ops.records(kind,id,position,body)
        values(target,key_id,pos,jsonb_build_object('id',key_id,'date',today,'text',item.label)||
          case when target='alerts' then jsonb_build_object('recipient',item.who,'page',case when item.kind='meetings' then 'Meetings' else 'Projects' end)
          else jsonb_build_object('developer',item.who) end)
        on conflict(kind,id) do nothing;
      if found then n:=n+1; end if;
    end loop;
  end if;
  if n>0 then
    perform set_config('applepai.audience','all',true);
    update applepai_ops.workspace set revision=revision+1 where singleton;
  end if;
  return n;
end $$;
revoke all on function applepai_ops.dispatch_business() from public,anon,authenticated;
select cron.schedule('applepai-business-dispatch','* * * * *','select applepai_ops.dispatch_business()');
commit;
