import {isDeepStrictEqual} from 'node:util'
import {groups,check} from './domain.js'

// Keep scope() as the final permission boundary even for prefiltered reads.
export async function readRecords(sql,me){
  const scoped=await readBusiness(sql,me)
  if(me.role==='Admin')return scoped
  const personal=await sql`select * from applepai_ops.records
    where (kind='expenses' and body->>'claimant'=${me.id})
       or (kind='payouts' and (body->>'payee'=${me.id} or body->>'payee' is null)) order by position,id`
  if(me.role==='Distributor'){
    const items=scoped.filter(r=>r.kind==='payments'&&r.body.direct).map(r=>r.id+'Partner')
    // Bind the serialized list as text so postgres.js doesn't encode it as a JSON string.
    if(items.length)personal.push(...await sql`select * from applepai_ops.records where kind='payouts' and body->>'item' in (select jsonb_array_elements_text(${JSON.stringify(items)}::text::jsonb)) and body->>'payee' is not null and body->>'payee'<>${me.id}`)
  }
  return [...scoped,...personal]
}
// Only use within a repeatable-read snapshot or under the workspace lock.
export async function readWorkspace(sql){
  const rows=[]
  let page=await sql`select * from applepai_ops.records order by position,id,kind limit 1000`
  for(;;){
    rows.push(...page)
    if(page.length<1000)return rows
    const last=page.at(-1)
    page=await sql`select * from applepai_ops.records
      where (position,id,kind)>(${last.position},${last.id},${last.kind})
      order by position,id,kind limit 1000`
  }
}
async function readBusiness(sql,me){
  if(me.role==='Admin')return readWorkspace(sql)
  if(me.role==='Developer')return sql`select * from applepai_ops.records
    where (kind in ('projects','notices') and body->>'developer'=${me.id})
       or (kind='deals' and id in (select body->>'sale' from applepai_ops.records
           where kind='projects' and body->>'developer'=${me.id}))
       or (kind='users' and body->>'role'='Admin' and body->>'status'='Active') order by position,id`
  if(me.role==='Distributor')return sql`
    with owned as (select id from applepai_ops.records where kind='teams' and body->>'distributor'=${me.id})
    select * from applepai_ops.records where (kind='teams' and id in (select id from owned))
    or (kind in ('partners','leads','tasks','meetings','visits','deals','payments','history')
        and body->>'team' in (select id from owned))
    or (kind='alerts' and body->>'recipient'=${me.id}) order by position,id`
  check(me.role==='Partner',403)
  return sql`
    with assigned as (select * from applepai_ops.records where body->>'partner'=${me.id}
      and kind in ('tasks','meetings','visits','deals','payments','history')),
    team as (select * from applepai_ops.records where kind='teams' and id=${me.team??null})
    select * from assigned union all select * from team union all
    select * from applepai_ops.records where
       (kind='partners' and id=${me.id})
       or (kind='users' and id in (select body->>'distributor' from team))
       or (kind='alerts' and body->>'recipient'=${me.id})
       or (kind='leads' and id in (select body->>'lead' from assigned
          where kind in ('tasks','meetings','deals') and body->>'status' is distinct from 'Cancelled'))
    order by position,id`
}

// Keep existing positions for ordered runs. A prepend, append or removal
// should not update every sibling. Reindex only on ties, reorder or overflow.
export function recordDiff(db,previous){
  const deletions=[],writes=[]
  const index=new Map()
  for(const row of previous){
    if(!index.has(row.kind))index.set(row.kind,new Map())
    index.get(row.kind).set(row.id,row)
  }
  for(const [group,keys] of Object.entries(groups))for(const kind of keys){
    const rows=db[group][kind],old=index.get(kind)??new Map()
    const first=rows.findIndex(r=>old.has(r.id))
    const start=first<0?0:old.get(rows[first].id).position-first
    let cursor=start
    const positions=rows.map(r=>{
      const n=old.get(r.id)?.position??cursor
      cursor=n+1
      return n
    })
    const renumber=positions.some((n,i)=>n < -2147483648||n>2147483647||(i>0&&n<=positions[i-1]))
    for(const [i,body] of rows.entries()){
      const prior=old.get(body.id),position=renumber?i:positions[i]
      old.delete(body.id)
      if(prior?.position!==position||!isDeepStrictEqual(prior.body,body))writes.push({kind,id:body.id,body,position})
    }
    for(const id of old.keys())deletions.push({kind,id})
  }
  return {deletions,writes}
}

export function audienceFor(rows){
  let sales=false,development=false
  for(const {kind} of rows){
    if(['logs','enquiries','messages','invoices','receipts','requests','adjustments'].includes(kind))continue
    if(['projects','notices'].includes(kind))development=true
    else if(['leads','tasks','meetings','visits','deals','history','alerts','payments'].includes(kind))sales=true
    else return 'all'
  }
  return sales&&development?'all':sales?'sales':development?'development':'admin'
}
export async function sync(sql,db,previous){
  const {deletions,writes}=recordDiff(db,previous)
  const audience=audienceFor([...deletions,...writes])
  if(deletions.length)await sql`delete from applepai_ops.records r using
    jsonb_to_recordset(${JSON.stringify(deletions)}::text::jsonb) as d(kind text,id text)
    where r.kind=d.kind and r.id=d.id`
  // Release any unique assignment held by an updated record before inserting its replacement.
  const existing=new Set(previous.map(r=>JSON.stringify([r.kind,r.id])))
  const batches=[[],[]]
  for(const row of writes)batches[existing.has(JSON.stringify([row.kind,row.id]))?0:1].push(row)
  for(const batch of batches)for(let i=0;i<batch.length;i+=200){
    await sql`insert into applepai_ops.records(kind,id,body,position)
      select kind,id,body,position from jsonb_to_recordset(${JSON.stringify(batch.slice(i,i+200))}::text::jsonb)
      as x(kind text,id text,body jsonb,position integer)
      on conflict(kind,id) do update set body=excluded.body,position=excluded.position`
  }
  return audience
}
