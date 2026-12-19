import {v2 as cloud} from 'cloudinary'
import {check} from './domain.js'

export function images(){
  const u=new URL(process.env.CLOUDINARY_URL)
  check(u.hostname==='edrhskoy',503)
  cloud.config({cloud_name:u.hostname,api_key:decodeURIComponent(u.username),api_secret:decodeURIComponent(u.password),secure:true})
  return cloud
}
export const mediaPath=(month,id)=>'applepai/crm-preview/'+month+'/'+id

export async function summary(sql){
  return await sql`select month,count(*)::int as sessions,
    (select count(*)::int from applepai_preview.media m where m.month=s.month) as images
    from applepai_preview.sessions s group by month order by month desc`
}

// Bounded, retryable batches. Keep the registry if Cloudinary is unavailable.
export async function purge(sql,month){
  check(/^\d{4}-(0[1-9]|1[012])$/.test(month))
  await sql`select pg_advisory_xact_lock(hashtext(${month}))`
  const batch=await sql`select id from applepai_preview.media where month=${month} limit 50`
  if(batch.length){
    const ids=batch.map(r=>mediaPath(month,r.id))
    const {deleted}=await images().api.delete_resources(ids,{invalidate:true})
    check(ids.every(id=>['deleted','not_found'].includes(deleted[id])),502)
    await sql`delete from applepai_preview.media where month=${month} and id in ${sql(batch.map(r=>r.id))}`
  }
  if((await sql`select 1 from applepai_preview.media where month=${month} limit 1`).length)return false
  await sql`delete from applepai_preview.sessions where month=${month}`
  return true
}
