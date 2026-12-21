import {createHash} from 'node:crypto'
import {check} from './domain.js'

export function writeKey(actor,body){
  if(!['save','upload','project','expense','bug'].includes(body.op)||body.requestId===undefined)return null
  check(typeof body.requestId==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(body.requestId))
  const digest=createHash('sha256').update(JSON.stringify([actor,body])).digest('hex')
  return {actor,id:body.requestId,digest}
}

export async function receipt(sql,key){
  if(!key)return null
  const [row]=await sql`select fingerprint,revision,media_id from applepai_ops.write_receipts
    where actor=${key.actor} and request_id=${key.id}`
  if(!row)return null
  check(row.fingerprint===key.digest,409)
  return row
}
export async function acknowledge(sql,key,revision,media=null){
  if(!key)return
  await sql`insert into applepai_ops.write_receipts(actor,request_id,fingerprint,revision,media_id)
    values(${key.actor},${key.id},${key.digest},${revision},${media})`
  // Bounded opportunistic cleanup. Browser retries last minutes, never days.
  if(key.id[0]==='0')await sql`delete from applepai_ops.write_receipts where ctid in
    (select ctid from applepai_ops.write_receipts where created_at<now()-interval '7 days'
     order by created_at limit 100 for update skip locked)`
}
