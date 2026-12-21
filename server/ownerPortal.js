import {v2 as cloud} from 'cloudinary'
import {check} from './domain.js'
import {bugAction} from './projects.js'
import {reconcile} from '../src/features/business.js'
import {allowedStep} from '../src/features/ownerRules.js'
import {sync} from './records.js'

export async function provisionOwners(sql,previous,db){
 for(const sale of db.s.deals){
  if(sale.status!=='Approved'||previous.s.deals.some(s=>s.id===sale.id&&s.status==='Approved'))continue
  check(sale.partner,409)
  await sql`insert into applepai_ops.salon_owners(sale,seller) values(${sale.id},${sale.partner})`
  sale.ownerRequired=true
  delete sale.planConfirmed
  delete sale.handoverVerified
 }
 reconcile(db)
}

export function imageUrls(row){
 if(row.images.length){
  const url=new URL(process.env.CLOUDINARY_URL)
  cloud.config({cloud_name:url.hostname,api_key:decodeURIComponent(url.username),api_secret:decodeURIComponent(url.password),secure:true})
 }
 return row.images.map(({url})=>{
  const id=url.match(/\/authenticated\/v\d+\/([\w-]+)\.(png|jpg|webp|jpeg)$/)
  check(id,409)
  return cloud.utils.private_download_url(id[1],id[2],{type:'authenticated',resource_type:'image',expires_at:Math.floor(Date.now()/1000)+300})
 })
}

export async function sellerPortal(sql,me,body,db,rows,log){
 const deal=db.s.deals.find(d=>d.id===body.id)
 const admin=me.role==='Admin'
 check(deal?.status==='Approved'&&(admin||(['Partner','Distributor'].includes(me.role)&&deal.partner===me.id)),403)
 const project=db.d.projects.find(p=>p.sale===body.id)
 const action=body.action||'invite'
 const [r]=await sql`select * from applepai_ops.salon_owners where sale=${body.id} for update`
 if(!r)return {legacy:true}
 check(r.seller===deal.partner,409)
 if(action==='invite'){
  check(r.seller===me.id&&!r.owner_id&&!deal.paidAt&&!deal.captured,403)
  if(new Date(r.expires_at)<=new Date()){
   const [fresh]=await sql`update applepai_ops.salon_owners set nonce=gen_random_uuid(),expires_at=now()+interval '7 days',challenge=null,ticket_hash=null where sale=${r.sale} returning nonce`
   r.nonce=fresh.nonce
  }
  return {link:r.nonce}
 }
 if(action==='info')return {registered:!!r.owner_id,approved:r.approved_at,setup:r.setup_at,confirmed:r.confirmed_at,verified:r.verified_at,delivered:!!project?.handover,
  ...(admin?{plan:r.plan,email:r.email,requirements:r.requirements,images:imageUrls(r),tickets:r.tickets}: {})}
 if(action==='forward'){
  check(admin&&project?.handover&&deal.paidAt&&!deal.paymentHold,403)
  const t=r.tickets.find(t=>t.id===body.ticket)
  check(t&&!t.bug&&(!t.paid||body.agreed===true),409)
  bugAction(db,me,{action:'report',id:project.id,developer:project.developer,title:t.title,description:t.description})
  t.bug=db.d.projects.find(p=>p.id===project.id).bugs[0].id
  await sql`update applepai_ops.salon_owners set tickets=${sql.json(r.tickets)} where sale=${r.sale}`
 }else{
  check(allowedStep(r,action,me,deal,project?.handover),409)
  if(action==='approve'){
   check(body.plan?.years===r.plan.years&&body.plan.branches===r.plan.branches,409)
   await sql`update applepai_ops.salon_owners set approved_at=now(),approved_by=${me.id} where sale=${r.sale}`
   deal.planConfirmed=true
  }else if(action==='setup'){
   await sql`update applepai_ops.salon_owners set setup_at=now() where sale=${r.sale}`
  }else{
   check(action==='verify'&&body.called===true,409)
   await sql`update applepai_ops.salon_owners set verified_at=now(),verified_by=${me.id} where sale=${r.sale}`
   deal.handoverVerified=true
   reconcile(db)
  }
 }
 await sync(sql,db,rows)
 await log('Owner portal · '+action+' · '+r.sale)
 return {saved:true}
}
