-- Populate the Admin projection for previously confirmed owner handovers.
with changed as (
  update applepai_ops.records p
  set body = jsonb_set(p.body, '{handover,confirmedDate}',
    to_jsonb(to_char(o.confirmed_at at time zone 'Asia/Kolkata', 'YYYY-MM-DD')))
  from applepai_ops.salon_owners o
  where p.kind='projects' and p.body->>'sale'=o.sale and o.confirmed_at is not null
    and jsonb_typeof(p.body->'handover')='object'
    and p.body#>>'{handover,confirmedDate}' is null
  returning p.id
)
update applepai_ops.workspace set revision=revision+1 where singleton and exists(select 1 from changed);
