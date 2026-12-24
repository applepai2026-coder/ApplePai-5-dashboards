import {phase} from '../src/features/saleStatus.js'
import {answers,domains,makeBrief} from './brief.js'
import {activeBuild,roles} from '../src/features/briefFields.js'
import {setupDetails,protectSetup} from './setup.js'
import {businessAsset} from './businessAsset.js'
import {bank,referrals} from './referrals.js'
import {allocation} from '../src/features/projectRules.js'
import {businessDate,plusWorkdays} from '../src/features/projectRules.js'
import {notifyOwner,saleAlert} from './ownerUpdates.js'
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
 if(!row.images.length)return []
 const config=new URL(process.env.CLOUDINARY_URL)
 cloud.config({cloud_name:config.hostname,api_key:decodeURIComponent(config.username),api_secret:decodeURIComponent(config.password),secure:true})
 return row.images.map(({url})=>{
  const asset=businessAsset(url,config.hostname)
  check(asset?.type==='image'&&['png','jpg','jpeg','webp'].includes(asset.format),409)
  return cloud.utils.private_download_url(asset.id,asset.format,{type:'authenticated',resource_type:'image',expires_at:Math.floor(Date.now()/1000)+300})
 })
}

export async function sellerPortal(sql,me,body,db,rows,log){
 const admin=me.role==='Admin',action=body.action||'invite'
 if(action==='payee'){
  check(admin&&typeof body.id==='string',403)
  return {bank:await bank(sql,body.id)}
 }
 if(action==='network'||action==='bank'){
  check(['Distributor','Partner','Developer'].includes(me.role),403)
  const details=await bank(sql,me.id,action==='bank'?body.details:null)
  if(action==='bank')await log('Updated own payout details')
  return {bank:details,rows:me.role==='Developer'?[]:await referrals(sql,me.id)}
 }
 if(action==='deliveries'||action==='advanceTest'){
  check(['Admin','Partner','Distributor'].includes(me.role),403)
  const teams=new Set(db.s.teams.filter(t=>t.distributor===me.id).map(t=>t.id))
  const sales=new Map(db.s.deals.filter(s=>s.status==='Approved'&&s.ownerRequired&&!s.paymentHold&&
    (admin||s.partner===me.id||me.role==='Distributor'&&teams.has(s.team))).map(s=>[s.id,s]))
  if(action==='deliveries'){
   if(!sales.size)return {items:[]}
   const items=[]
   const orders=await sql`select o.sale,o.seller,o.setup_at,o.confirmed_at,o.verified_at,o.visit,t.paid_at,t.stage
    from applepai_ops.salon_owners o left join applepai_ops.owner_test_checkout t
    on t.sale=o.sale and not t.review and t.amount::text=o.plan->>'total'
    where o.sale = any(${[...sales.keys()]}::text[]) and o.approved_at is not null order by t.paid_at desc nulls last`
   for(const o of orders){
    const s=sales.get(o.sale)
    if(!s||s.partner!==o.seller)continue
    const test=!s.paidAt
    if(test&&(!o.paid_at||s.captured||o.stage===6)||!test&&o.verified_at)continue
    const lead=db.s.leads.find(l=>l.id===s.lead)
    const seller=db.s.partners.find(p=>p.id===s.partner)||db.a.users.find(u=>u.id===s.partner)
    items.push({setupReadyAt:s.setupReadyAt,setupScheduledAt:s.setupScheduledAt,outForSetupAt:s.outForSetupAt,id:s.id,partner:s.partner,ownerRequired:true,paidAt:s.paidAt,at:s.paidAt||o.paid_at,
     name:lead?.name,seller:seller?.name||s.marketing,test,testPayment:s.testPayment,stage:test?o.stage:null,visit:test?null:o.visit,
     status:o.confirmed_at?'Verify owner call':o.setup_at?'Awaiting owner confirmation':o.visit?(o.visit.phase==='scheduled'?'Ready for setup · Visit scheduled':'Out for setup'):s.setupReadyAt?'Ready for setup':db.d.projects.some(p=>p.sale===s.id&&p.status==='Completed')?'Development ready':'Development'})
   }
   return {items}
  }
  const s=sales.get(body.id)
  check(s&&!s.paidAt&&!s.captured,409)
  const n=body.stage
  check(Number.isInteger(n)&&(n===3?s.partner===me.id:admin&&[0,1,2,5].includes(n)),403)
  const result=await sql`update applepai_ops.owner_test_checkout t set stage=stage+1
   from applepai_ops.salon_owners o where o.sale=t.sale and t.sale=${s.id} and o.seller=${s.partner}
   and t.stage=${n} and t.paid_at is not null and not t.review and o.approved_at is not null
   and t.amount::text=o.plan->>'total' returning t.stage`
  check(result.length,409)
  await notifyOwner(sql,s.id,'Test delivery · '+['Under development','Development ready','Ready for setup','Confirm your handover','','Handover verified'][n],'Delivery')
  await log('Test delivery · '+s.id+' · step '+(n+1))
  return {saved:true}
 }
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
  const owners=await sql`select o.sale,email,registered_at,plan,approved_at,setup_at,confirmed_at,verified_at,visit,activity_at,
   o.profile,o.owner_id,o.ui_request,
   (jsonb_array_length(o.images)>0 or exists(select 1 from jsonb_each_text(o.requirements-'_build') x where trim(x.value)<>'')) as has_brief,t.paid_at test_at,t.stage,t.reports,
   exists(select 1 from jsonb_array_elements(tickets) t where t->>'bug' is null) as needs_quote
   from applepai_ops.salon_owners o left join applepai_ops.owner_test_checkout t on t.sale=o.sale and not t.review
    and t.amount::text=o.plan->>'total' and t.paid_at is not null
   where exists(select 1 from applepai_ops.records d where d.kind='deals' and d.id=o.sale and d.body->>'status'='Approved')
   order by coalesce(activity_at,registered_at) desc nulls last`
  return {owners,rates}
 }
 if(action==='salesIndex'){
  check(['Admin','Distributor','Partner'].includes(me.role),403)
  const teams=new Set(db.s.teams.filter(t=>t.distributor===me.id).map(t=>t.id))
  const deals=new Map(db.s.deals.filter(s=>s.status==='Approved'&&s.ownerRequired&&
   (admin||me.id===s.partner||me.role==='Distributor'&&teams.has(s.team))).map(s=>[s.id,s]))
  const projects=new Map(db.d.projects.map(p=>[p.sale,p]))
  const rows=deals.size?await sql`select sale,registered_at,profile->>'phone' phone,setup_at,confirmed_at,verified_at,visit
   from applepai_ops.salon_owners where sale in (select jsonb_array_elements_text(${JSON.stringify([...deals.keys()])}::text::jsonb))`:[]
  const items=rows.map(o=>({id:o.sale,registered:!!o.registered_at,phone:o.phone,verifiedAt:o.verified_at,
   stage:phase(deals.get(o.sale),projects.get(o.sale),o)}))
  return {items,owners:admin?[]:await referrals(sql,me.id)}
 }
 if(action==='briefIndex'){
  check(admin||me.role==='Developer',403)
  const paid=new Set(db.s.deals.filter(s=>s.paidAt&&!s.paymentHold&&s.status==='Approved').map(s=>s.id))
  const ids=db.d.projects.filter(p=>activeBuild(p)&&paid.has(p.sale)&&(admin||p.developer===me.id)).map(p=>p.sale)
  if(!ids.length)return {items:[]}
  const items=await sql`select sale,profile->>'phone' phone,requirements->'_build'->>'submittedAt' submitted,
    requirements->'_build'->>'request' request from applepai_ops.salon_owners where owner_id is not null and sale in (select jsonb_array_elements_text(${JSON.stringify(ids)}::text::jsonb))`
  for(const item of items)if(!item.phone)item.phone=db.s.leads.find(l=>l.id===db.s.deals.find(s=>s.id===item.sale)?.lead)?.phone
  return {items}
 }
 const deal=db.s.deals.find(d=>d.id===body.id)
 const project=db.d.projects.find(p=>p.sale===body.id)
 const developer=me.role==='Developer'&&project?.developer===me.id&&activeBuild(project)&&!!deal?.paidAt&&!deal.paymentHold
 check(deal?.status==='Approved'&&(admin||(['Partner','Distributor'].includes(me.role)&&deal.partner===me.id)||(developer&&['brief','request','prd','configure'].includes(action))),403)
 const [r]=await sql`select * from applepai_ops.salon_owners where sale=${body.id} for update`
 if(!r)return {legacy:true}
 check(r.seller===deal.partner,409)
 if(action==='prd'||action==='configure'){
  const config=r.requirements._build
  check((admin||developer)&&activeBuild(project)&&deal.paidAt&&!deal.paymentHold&&r.owner_id&&config?.submittedAt,403)
  if(action==='configure'){
   check(config.submittedAt===body.submittedAt&&config.updatedAt===body.updatedAt,409)
   const hosts=domains(body.hosts),icons={...config.icons}
   for(const role of roles){
    const id=body.icons?.[role]
    if(id){
     check(typeof id==='string')
     const [asset]=await sql`select m.url from applepai_ops.media m join applepai_ops.identities i on i.user_id=m.owner_id
      where i.member_id=${me.id} and m.folder='projects' and m.id::text=${id}`
     check(asset&&businessAsset(asset.url,new URL(process.env.CLOUDINARY_URL).hostname)?.format==='png',403)
     icons[role]={url:asset.url}
    }
    check(icons[role])
   }
   r.requirements._build={...config,icons,hosts,updatedAt:new Date().toISOString()}
   await sql`update applepai_ops.salon_owners set requirements=${sql.json(r.requirements)} where sale=${r.sale}`
   await log('Updated app domains and icons · '+project.id)
  }
  return makeBrief(r,project,images=>imageUrls({images}))
 }
 if(action==='brief'||action==='request'||action==='message'){
  check((admin||developer)&&r.owner_id,403)
  const lead=db.s.leads.find(l=>l.id===deal.lead)
  if(action==='brief')return {phone:r.profile?.phone||lead?.phone,requirements:answers(r.requirements),images:imageUrls(r)}
  check(typeof body.text==='string'&&body.text.trim()&&body.text.length<=2000)
  if(action==='request'){
   r.requirements._build={...r.requirements._build,request:body.text.trim()}
   await sql`update applepai_ops.salon_owners set requirements=${sql.json(r.requirements)} where sale=${r.sale}`
  }
  await notifyOwner(sql,r.sale,body.text.trim(),action==='request'?'Requirements':'Home')
  await log('Owner message · '+r.sale)
  return {saved:true}
 }
 if(action==='preview'){
  check(admin&&r.owner_id,403)
  await log('Viewed owner workspace · '+r.sale)
  return {preview:true,notifications:r.notifications,visit:r.visit,plan:r.plan,requirements:answers(r.requirements),images:imageUrls(r),tickets:r.tickets,handover:project?.handover}
 }
 if(['ready','schedule','dispatch'].includes(action)){
  check(r.owner_id&&r.approved_at&&project?.status==='Completed'&&deal.paidAt&&!deal.paymentHold&&!r.setup_at&&!r.verified_at&&!deal.outForSetupAt,409)
  const now=new Date().toISOString()
  if(action==='ready'){
   check(admin&&!deal.setupReadyAt&&!r.visit,409)
   if(!project.setupSeal&&!project.handover){
    // Pre-upgrade projects did not collect setup information at submission.
    project.setupSeal=protectSetup(body.setup,project.id)
    project.handover={...setupDetails(body.setup),owner:r.profile?.owner||r.email,date:businessDate(),by:me.id}
   }else if(project.setupSeal){
    const details=setupDetails(project.deliveries[0])
    project.handover={...details,owner:r.profile?.owner||r.email,date:businessDate(),by:me.id}
   }
   check(project.handover?.links?.length===4,409)
   deal.setupReadyAt=now
   await saleAlert(sql,deal,'Ready for setup · Schedule the salon visit')
   await notifyOwner(sql,r.sale,'Ready for setup. Your representative will contact you.','Delivery')
  }else{
   check(me.id===r.seller&&deal.setupReadyAt,403)
   if(action==='schedule'){
    const deadline=plusWorkdays(businessDate(new Date(deal.paidAt)))
    check(!r.visit&&!deal.setupScheduledAt&&typeof body.name==='string'&&body.name.trim()&&body.name.length<=100&&typeof body.phone==='string'&&/^[6-9]\d{9}$/.test(body.phone))
    check(typeof body.time==='string'&&Date.parse(body.time)>Date.now()&&businessDate(new Date(body.time))<=deadline,409)
    deal.setupScheduledAt=now
    const visit={name:body.name.trim(),phone:body.phone,time:new Date(body.time).toISOString(),phase:'scheduled'}
    await sql`update applepai_ops.salon_owners set visit=${sql.json(visit)} where sale=${r.sale}`
    await notifyOwner(sql,r.sale,'Setup scheduled · '+visit.name+' will visit your salon.','Delivery')
   }else{
    check(deal.setupScheduledAt&&r.visit?.phase==='scheduled',409)
    deal.outForSetupAt=now
    await sql`update applepai_ops.salon_owners set visit=${sql.json({...r.visit,phase:'out',departedAt:now})} where sale=${r.sale}`
    await notifyOwner(sql,r.sale,'Out for setup · '+r.visit.name+' is on the way.','Delivery')
   }
  }
  await sync(sql,db,rows)
  await log('Setup · '+action+' · '+r.sale)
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
 if(action==='info')return {requestKey:deal.requestKey,phone:r.profile?.phone||db.s.leads.find(l=>l.id===deal.lead)?.phone,visit:r.visit,registered:!!r.owner_id,approved:r.approved_at,setup:r.setup_at,confirmed:r.confirmed_at,verified:r.verified_at,delivered:!!project?.handover,
  ...(admin?{plan:r.plan,email:r.email,requirements:answers(r.requirements),images:imageUrls(r),tickets:r.tickets}: {})}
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
  if(action==='reject'||action==='approve'){
   check(allowedStep(r,'approve',me,deal)&&same(body.plan,r.plan)&&body.requestKey===deal.requestKey&&!deal.captured&&!deal.planConfirmed,409)
   if(action==='reject'){
    await sql`update applepai_ops.salon_owners set plan=null,activity_at=now() where sale=${r.sale}`
    deal.planState='Rejected'
    await notifyOwner(sql,r.sale,'Purchase plan rejected. Please review and submit a new request.','Purchase')
    await sync(sql,db,rows)
    await log('Rejected purchase plan · '+r.sale)
    return {saved:true}
   }
  }
  check(allowedStep(r,action,me,deal,project?.handover),409)
  if(action==='approve'){
   check(same(body.plan,r.plan)&&!deal.captured,409)
   const invoice=db.a.invoices.find(i=>i.id===r.sale)
   check(invoice&&!invoice.paidAt&&!db.a.receipts.some(x=>x.invoice===r.sale&&x.status!=='Rejected'),409)
   check(!((await sql`select sale from applepai_ops.checkout where sale=${r.sale} and order_id is not null`).length),409)
   const [{rates}]=await sql`select rates from applepai_ops.owner_pricing where singleton`
   const current=quote(r.plan,rates)
   const total=current?.total
   check(total&&total===r.plan.total&&deal.ownerRequired&&(!r.plan.designCode||quote(r.plan,rates).designFee===r.plan.designFee),409)
   deal.basePrice=current.base
   deal.price=current.base
   const row=db.s.payments.find(p=>p.sale===deal.id)
   check(row&&!row.paid&&!row.partnerPaid&&!row.partnerFunded,409)
   Object.assign(row,allocation(deal))
   invoice.amount=total
   deal.approvedTotal=total
   await notifyOwner(sql,r.sale,'Purchase approved · ₹'+total.toLocaleString('en-IN')+' due','Purchase')
   await sql`update applepai_ops.salon_owners set approved_at=now(),approved_by=${me.id} where sale=${r.sale}`
   deal.planConfirmed=true
   deal.planState='Approved'
  }else if(action==='setup'){
   check(r.visit&&r.visit.phase!=='scheduled',409)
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
