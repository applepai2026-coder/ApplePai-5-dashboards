begin;
-- Only migrate open, unpaid sales. Keep an in-flight order or a receipt intact.
select revision from applepai_ops.workspace where singleton for update;
with added as (
 insert into applepai_ops.salon_owners(sale,seller)
 select d.id,d.body->>'partner' from applepai_ops.records d
 where d.kind='deals' and d.body->>'status'='Approved'
 and coalesce(d.body->>'paidAt','')='' and coalesce(d.body->>'captured','false')='false'
 and nullif(d.body->>'partner','') is not null
 and not exists(select 1 from applepai_ops.records r where r.kind='receipts' and r.body->>'invoice'=d.id)
 and not exists(select 1 from applepai_ops.checkout c where c.sale=d.id and c.order_id is not null)
 on conflict do nothing returning sale
), flagged as (
 update applepai_ops.records set body=body||'{"ownerRequired":true}'::jsonb
 where kind='deals' and id in (select sale from added) returning id
), rotated as (
 update applepai_ops.checkout set link=gen_random_uuid() where order_id is null and sale in (select id from flagged)
)
update applepai_ops.workspace set revision=revision+1 where singleton and exists(select 1 from flagged);
commit;
