import {notifyOwner} from './ownerUpdates.js'
import {validRates,quote} from '../src/features/ownerPricing.js'
import {isDeepStrictEqual as same} from 'node:util'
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
 const admin=me.role==='Admin',action=body.action||'invite'
 if(action==='directory'||action==='pricing'){
  check(admin,403)
  const [{rates}]=await sql`select rates from applepai_ops.owner_pricing where singleton`
  if(action==='pricing'){
   check(validRates(body.rates)&&same(body.previous,rates),409)
   const {domain,large}=body.rates
   await sql`update applepai_ops.owner_pricing set rates=${sql.json({domain,large})},changed_at=now() where singleton`
   await log('Updated CRM add-on rates')
   return {saved:true}
  }
  const owners=await sql`select sale,email,registered_at,plan,approved_at,setup_at,confirmed_at,verified_at,visit,activity_at,
   exists(select 1 from jsonb_array_elements(tickets) t where t->>'bug' is null) as needs_quote
   from applepai_ops.salon_owners o
   where exists(select 1 from applepai_ops.records d where d.kind='deals' and d.id=o.sale and d.body->>'status'='Approved')
   order by coalesce(activity_at,registered_at) desc nulls last`
  return {owners,rates}
 }
 const deal=db.s.deals.find(d=>d.id===body.id)
 const project=db.d.projects.find(p=>p.sale===body.id)
 const developer=me.role==='Developer'&&project?.developer===me.id&&project.status==='In progress'&&!!deal?.paidAt&&!deal.paymentHold
 check(deal?.status==='Approved'&&(admin||(['Partner','Distributor'].includes(me.role)&&deal.partner===me.id)||(developer&&['brief','request'].includes(action))),403)
 const [r]=await sql`select * from applepai_ops.salon_owners where sale=${body.id} for update`
 if(!r)return {legacy:true}
 check(r.seller===deal.partner,409)
 if(action==='brief'||action==='request'||action==='message'){
  check((admin||developer)&&r.owner_id,403)
  const lead=db.s.leads.find(l=>l.id===deal.lead)
  if(action==='brief')return {phone:lead?.phone,requirements:r.requirements,images:imageUrls(r)}
  check(typeof body.text==='string'&&body.text.trim()&&body.text.length<=2000)
  await notifyOwner(sql,r.sale,body.text.trim(),action==='request'?'Requirements':'Home')
  await log('Owner message · '+r.sale)
  return {saved:true}
 }
 if(action==='preview'){
  check(admin&&r.owner_id,403)
  await log('Viewed owner workspace · '+r.sale)
  return {preview:true,notifications:r.notifications,visit:r.visit,plan:r.plan,requirements:r.requirements,images:imageUrls(r),tickets:r.tickets,handover:project?.handover}
 }
 if(action==='schedule'){
  check(admin&&r.owner_id&&project?.handover&&deal.paidAt&&!deal.paymentHold&&!r.setup_at,409)
  check(typeof body.name==='string'&&body.name.trim()&&body.name.length<=100&&/^[6-9]\d{9}$/.test(body.phone)&&Number.isFinite(Date.parse(body.time))&&Date.parse(body.time)>Date.now())
  const visit={name:body.name.trim(),phone:body.phone,time:new Date(body.time).toISOString()}
  await sql`update applepai_ops.salon_owners set visit=${sql.json(visit)} where sale=${r.sale}`
  await notifyOwner(sql,r.sale,'Out for setup · '+visit.name+' will visit your salon.','Delivery')
  await log('Setup visit scheduled · '+r.sale)
  return {saved:true}
 }
 if(action==='invite'){
  check(r.seller===me.id&&!r.owner_id&&!deal.paidAt&&!deal.captured,403)
  if(new Date(r.expires_at)<=new Date()){
   const [fresh]=await sql`update applepai_ops.salon_owners set nonce=gen_random_uuid(),expires_at=now()+interval '7 days',challenge=null,ticket_hash=null where sale=${r.sale} returning nonce`
   r.nonce=fresh.nonce
  }
  return {link:r.nonce}
 }
 if(action==='info')return {visit:r.visit,registered:!!r.owner_id,approved:r.approved_at,setup:r.setup_at,confirmed:r.confirmed_at,verified:r.verified_at,delivered:!!project?.handover,
  ...(admin?{plan:r.plan,email:r.email,requirements:r.requirements,images:imageUrls(r),tickets:r.tickets}: {})}
 if(action==='forward'){
  check(admin&&project?.handover&&deal.paidAt&&!deal.paymentHold,403)
  const t=r.tickets.find(t=>t.id===body.ticket)
  check(t&&!t.bug&&(!t.paid||body.agreed===true),409)
  bugAction(db,me,{action:'report',id:project.id,developer:project.developer,title:t.title,description:t.description})
  const bug=db.d.projects.find(p=>p.id===project.id).bugs[0]
  t.bug=bug.id
  bug.ownerTicket=t.id
  await sql`update applepai_ops.salon_owners set tickets=${sql.json(r.tickets)} where sale=${r.sale}`
 }else{
  check(allowedStep(r,action,me,deal,project?.handover),409)
  if(action==='approve'){
   check(same(body.plan,r.plan)&&!deal.captured,409)
   const invoice=db.a.invoices.find(i=>i.id===r.sale)
   check(invoice&&!invoice.paidAt&&!db.a.receipts.some(x=>x.invoice===r.sale&&x.status!=='Rejected'),409)
   check(!((await sql`select sale from applepai_ops.checkout where sale=${r.sale} and order_id is not null`).length),409)
   const [{rates}]=await sql`select rates from applepai_ops.owner_pricing where singleton`
   const total=quote(r.plan,rates)?.total
   check(total&&total===r.plan.total&&deal.ownerRequired&&(!r.plan.designCode||quote(r.plan,rates).designFee===r.plan.designFee),409)
   invoice.amount=total
   deal.approvedTotal=total
   await notifyOwner(sql,r.sale,'Purchase approved · ₹'+total.toLocaleString('en-IN')+' due','Purchase')
   await sql`update applepai_ops.salon_owners set approved_at=now(),approved_by=${me.id} where sale=${r.sale}`
   deal.planConfirmed=true
  }else if(action==='setup'){
   check(r.visit,409)
   await notifyOwner(sql,r.sale,'Setup complete. Please confirm your handover.','Delivery')
   await sql`update applepai_ops.salon_owners set setup_at=now() where sale=${r.sale}`
  }else{
   check(action==='verify'&&body.called===true,409)
   await sql`update applepai_ops.salon_owners set verified_at=now(),verified_by=${me.id} where sale=${r.sale}`
   await notifyOwner(sql,r.sale,'Handover verified by Admin','Delivery')
   deal.handoverVerified=true
   reconcile(db)
  }
 }
 await sync(sql,db,rows)
 await log('Owner portal · '+action+' · '+r.sale)
 return {saved:true}
}
