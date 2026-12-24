import {answers,submission} from '../server/brief.js'
import {mediaKinds} from '../src/features/briefFields.js'
import {activation} from '../server/setup.js'
import {assemble} from '../server/domain.js'
import {readWorkspace,sync} from '../server/records.js'
import {reconcile} from '../src/features/business.js'
import {saleAlert} from '../server/ownerUpdates.js'
import {bank,referrals,referralAttempt,createReferral} from '../server/referrals.js'
import {notifyOwner,developmentNotice} from '../server/ownerUpdates.js'
import {quote} from '../src/features/ownerPricing.js'
import postgres from 'postgres'
import {createClient} from '@supabase/supabase-js'
import {randomUUID,createHash} from 'node:crypto'
import {v2 as cloud} from 'cloudinary'
import {check} from '../server/domain.js'
import {imageUrls} from '../server/ownerPortal.js'
import {ownerTestLink,testKeys} from '../server/ownerTestCheckout.js'
import {ownerSimulator,paymentMode} from '../server/paymentMode.js'
import {enabled} from '../server/checkout.js'
import {designFor} from '../src/features/siteDesigns.js'
import {businessDate,plusWorkdays} from '../src/features/projectRules.js'
import {supportUntil,validPassword,validPlan} from '../src/features/ownerRules.js'

let pool
const hash=text=>createHash('sha256').update(text).digest('hex')
const uuid=v=>typeof v==='string'&&/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(v)
const clean=(v,n)=>{
 check(typeof v==='string'&&v.length<=n&&!/(data:.*;base64|blob:|[A-Za-z0-9+/]{512})/i.test(v))
 return v.trim()
}
function auth(server=false){
 const e=process.env
 return createClient(e.VITE_SUPABASE_URL,server?(e.SUPABASE_SECRET_KEY||e.SUPABASE_SERVICE_ROLE_KEY):e.VITE_SUPABASE_PUBLISHABLE_KEY,{auth:{persistSession:false,autoRefreshToken:false}}).auth
}
async function changed(tx){
 await tx`update applepai_ops.workspace set revision=revision+1 where singleton`
}
function profileOf(b){
 const profile={owner:clean(b.owner,100),salon:clean(b.salon,120),phone:clean(b.phone,10),address:clean(b.address,300)}
 check(profile.owner&&profile.salon&&profile.address&&/^[6-9][0-9]{9}$/.test(profile.phone),422)
 return profile
}
async function onboarding(tx,b){
 if(b.op==='password'){
  check(uuid(b.ticket)&&validPassword(b.password))
  await tx`select revision from applepai_ops.workspace where singleton for update`
  const [r]=await tx`select * from applepai_ops.salon_owners where ticket_hash=${hash(b.ticket)} and ticket_until>now() and ((referred_by is not null and owner_id is null) or sale in (select id from applepai_ops.records where kind='deals' and body->>'status'='Approved')) for update`
  check(r&&(!r.owner_id||r.owner_id===r.ticket_uid),403)
  const [user]=await tx`select id from auth.users where id=${r.ticket_uid} and lower(email)=${r.ticket_email} and email_confirmed_at is not null
    and not exists(select 1 from applepai_ops.identities where user_id=${r.ticket_uid})`
  check(user,403)
  if(!r.owner_id){
   const profile=profileOf(b)
   if(b.bankName||b.bankPhone||b.upi)await bank(tx,'owner:'+r.sale,{name:b.bankName,phone:b.bankPhone,upi:b.upi})
   if(r.referred_by)await createReferral(tx,r,profile)
   await tx`update applepai_ops.salon_owners set profile=${tx.json(profile)} where sale=${r.sale}`
  }
  if(!r.owner_id){
   const [sale]=await tx`select body from applepai_ops.records where kind='deals' and id=${r.sale}`
   check(sale?.body?.status==='Approved',409)
   await saleAlert(tx,sale.body,'Salon owner registered · Follow up about the purchase')
  }
  const {error}=await auth(true).admin.updateUserById(user.id,{password:b.password})
  check(!error,422)
  await tx`update applepai_ops.salon_owners set owner_id=${user.id},email=ticket_email,registered_at=coalesce(registered_at,now()),nonce=gen_random_uuid(),ticket_hash=null,ticket_uid=null,ticket_email=null,challenge=null where sale=${r.sale}`
  await changed(tx)
  await notifyOwner(tx,r.sale,r.owner_id?'Password changed':'Welcome to ApplePai. Choose your CRM plan.',r.owner_id?'Account':'Purchase')
  return {saved:true}
 }
 const reset=b.reset===true
 check(!reset||b.op!=='validate',400)
 if(b.op==='send')check(process.env.APPLEPAI_OWNER_EMAIL_READY==='true',503)
 const email=String(b.email||'').toLowerCase().trim()
 if(b.op!=='validate')check(email.length<255&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)&&!email.endsWith('.invalid'))
 if(!reset)check(uuid(b.invite),403)
 const attempt=reset?null:await referralAttempt(tx,b,email,'ref-'+hash(b.invite+'|'+email))
 const [r]=attempt?[attempt]:await tx`select o.* from applepai_ops.salon_owners o join applepai_ops.records d on d.kind='deals' and d.id=o.sale where d.body->>'status'='Approved'
 and ${reset?tx`o.email=${email} and o.owner_id is not null`:tx`o.nonce=${b.invite} and o.owner_id is null and o.expires_at>now()`} for update of o`
 if(reset&&!r&&b.op==='send')return {sent:true}
 check(r,403)
 if(b.op==='validate')return {valid:true,ready:process.env.APPLEPAI_OWNER_EMAIL_READY==='true'}
 if(b.op==='send'){
  check(!r.sent_at||Date.now()-new Date(r.sent_at)>60000,429)
  if(!reset)check(!(await tx`select sale from applepai_ops.salon_owners where email=${email}`).length,409)
  const {error}=await auth().signInWithOtp({email,options:{shouldCreateUser:!reset}})
  check(!error,error?.status===429?429:503)
  await tx`update applepai_ops.salon_owners set sent_at=now(),challenge=${hash(email)},ticket_hash=null where sale=${r.sale}`
  return {sent:true}
 }
 check(r.challenge===hash(email)&&/^\d{6,10}$/.test(b.code)&&Date.now()-new Date(r.sent_at)<600000,403)
 const verifier=auth()
 const {data,error}=await verifier.verifyOtp({email,token:b.code,type:'email'})
 check(!error&&data.user?.email===email&&(!reset||data.user.id===r.owner_id),403)
 await verifier.signOut({scope:'local'})
 const ticket=randomUUID()
 await tx`update applepai_ops.salon_owners set challenge=null,ticket_hash=${hash(ticket)},ticket_until=now()+interval '10 minutes',ticket_uid=${data.user.id},ticket_email=${email} where sale=${r.sale}`
 return {ticket}
}
export async function workspace(tx,b,user){
 if(b.op!=='load')await tx`select revision from applepai_ops.workspace where singleton for update`
 const [r]=await tx`select o.*,exists(select 1 from applepai_ops.owner_test_checkout ot where ot.sale=o.sale and ot.stage=1) legacy_started,d.body deal,l.body lead,i.body invoice,p.body project from applepai_ops.salon_owners o
 join applepai_ops.records d on d.kind='deals' and d.id=o.sale
 join applepai_ops.records l on l.kind='leads' and l.id=d.body->>'lead'
 join applepai_ops.records i on i.kind='invoices' and i.id=o.sale
 left join applepai_ops.records p on p.kind='projects' and p.body->>'sale'=o.sale
 where o.owner_id=${user.id} and o.email=${user.email} and d.body->>'status'='Approved'`
 check(r,403)
 const {deal,project}=r
 if(deal.reviewOnly)check(['load','checkout','read'].includes(b.op),403)
 const paid=!!deal.paidAt&&!deal.paymentHold
 const simulation=ownerSimulator()&&deal.ownerRequired&&!!r.approved_at&&!paid&&!deal.captured&&!deal.paymentHold&&!r.invoice.paymentReview
 const testOnline=simulation&&['load','checkout'].includes(b.op)&&!!(await testKeys(tx))
 const dispatched=!!deal.outForSetupAt&&r.visit?.phase==='out'
 const handover=paid&&(dispatched||r.setup_at||(!deal.setupReadyAt&&!project?.setupSeal))?project?.handover:null
 if(deal.reviewOnly&&b.op==='checkout')check(testOnline,409)
 if(b.op==='activation'){
  check(paid&&handover&&dispatched&&project.status==='Completed',403)
  const url=activation(project)
  await tx`update applepai_ops.records set body=body-'setupSeal' where kind='projects' and id=${project.id}`
  await changed(tx)
  return {url}
 }
 const [attempt]=simulation?await tx`select paid_at,review,stage,accepted_at,reports from applepai_ops.owner_test_checkout where sale=${r.sale} and amount=${r.invoice.amount}`:[]
 const simulated=!!attempt?.paid_at&&!attempt.review
 const accepted=simulated?attempt.accepted_at:handover&&r.confirmed_at
 const until=accepted?supportUntil(businessDate(new Date(accepted))):null
 const purchasedAt=paid?deal.paidAt:simulated?attempt.paid_at:null
 if(b.op==='referrals'||b.op==='bank'){
  const transfers=await tx`select p.body->>'message' message,p.body->>'reference' reference,p.body->>'amount' amount,p.body->>'date' date,m.url
    from applepai_ops.records p left join applepai_ops.media m on m.id::text=p.body->>'mediaId' and m.folder='payouts'
    where p.kind='payouts' and p.body->>'payee'=${'owner:'+r.sale} order by p.position`
  return {transfers:transfers.map(({url,...p})=>({...p,proof:url?imageUrls({images:[{url}]})[0]:null})),code:r.referral_code,rows:await referrals(tx,r.sale,true),bank:await bank(tx,'owner:'+r.sale,b.op==='bank'?b.details:null)}
 }
 if(b.op==='load'){
  const receipts=await tx`select body->>'date' date,body->>'reference' reference,body->>'amount' amount,body->'test' test from applepai_ops.records where kind='receipts' and body->>'invoice'=${r.sale} and body->>'status'='Verified'`
  const [{rates}]=await tx`select rates from applepai_ops.owner_pricing where singleton`
  return {reviewOnly:deal.reviewOnly===true,profile:r.profile||{salon:r.lead.name,owner:r.lead.owner,phone:r.lead.phone,address:r.lead.area},email:r.email,ownerId:r.owner_id,
    target:purchasedAt?plusWorkdays(businessDate(new Date(purchasedAt))):null,upgrade:r.ui_request?.test===simulated?r.ui_request:null,
    testStage:simulated?attempt.stage:null,simulation:simulated||testOnline,testComplete:simulated,testReview:!!attempt?.review,rates,notifications:r.notifications,readAt:r.read_at,setupReadyAt:deal.setupReadyAt,planState:deal.planState,visit:r.visit,salon:r.lead.name,owner:r.lead.owner,id:r.sale,amount:r.invoice.amount,date:r.invoice.date,paid,paidAt:deal.paidAt,review:!!deal.paymentHold,captured:deal.captured,receipts,plan:r.plan,approved:r.approved_at,
    online:testOnline||enabled(),test:simulated||testOnline||!!r.invoice.testPayment||(!paid&&paymentMode()==='test'),requirements:answers(r.requirements),requested:r.requirements._build?.request,submitted:r.requirements._build?.submittedAt,imageLabels:r.images.map(i=>[i.category,i.caption].filter(Boolean).join(' · ')),images:imageUrls(r),status:project?.status||(deal.testPayment&&r.legacy_started?'In progress':undefined),dispatched,hasActivation:!!(handover&&project?.setupSeal),handover,until,free:!!until&&businessDate()<until,setup:r.setup_at,confirmed:r.confirmed_at,verified:r.verified_at,
    tickets:simulated?attempt.reports:r.tickets.map(t=>{const bug=project?.bugs?.find(x=>x.id===t.bug);return {...t,status:bug?.closedAt?'Resolved':bug?.fixedAt?'Under review':bug?'Assigned':t.paid?'Quote requested':'Reported'}})}
 }
 if(b.op==='profile'){
  const profile=profileOf(b)
  await tx`update applepai_ops.salon_owners set profile=${tx.json(profile)} where sale=${r.sale}`
 }else if(b.op==='upgrade'){
  check(simulated?!!attempt.accepted_at:paid&&!!r.verified_at&&!!deal.handoverVerified,409)
  const design=designFor(b.code)
  check((paid||simulated)&&r.plan&&typeof b.code==='string'&&design&&design!==designFor(r.plan.designCode)&&!deal.paymentHold,409)
  const request={code:design.code,name:design.name,fee:design.fee,test:simulated,at:new Date().toISOString()}
  check(r.ui_request?.code!==b.code||r.ui_request?.test!==simulated,409)
  await tx`update applepai_ops.salon_owners set ui_request=${tx.json(request)},activity_at=now() where sale=${r.sale}`
  await notifyOwner(tx,r.sale,'UI upgrade requested · '+design.name+'. No charge yet.','Purchase')
 }else if(b.op==='testConfirm'){
  check(simulated&&attempt.stage===4&&b.confirm===true,409)
  const [ok]=await tx`update applepai_ops.owner_test_checkout set stage=5,accepted_at=now() where sale=${r.sale} and not review and stage=4 returning sale`
  check(ok,409)
  await notifyOwner(tx,r.sale,'Test handover confirmed. One month of simulated support has started.','Support')
 }else if(b.op==='bug'&&simulated){
  const title=clean(b.title,120),description=clean(b.description,2000)
  check(accepted&&title&&description&&attempt.reports.length<100&&(businessDate()<until||b.quote===true),409)
  const report={id:randomUUID(),title,description,date:businessDate(),status:businessDate()<until?'Test report':'Test quote requested'}
  await tx`update applepai_ops.owner_test_checkout set reports=${tx.json([report,...attempt.reports])} where sale=${r.sale}`
  await notifyOwner(tx,r.sale,'Test report submitted · '+title,'Support')
 }else if(b.op==='plan'){
  check(!r.approved_at&&!paid&&validPlan(b),409)
  const [{rates}]=await tx`select rates from applepai_ops.owner_pricing where singleton`
  const plan=quote(b,rates)
  check(plan&&plan.total===b.total&&!paid&&!deal.captured,409)
  await tx`update applepai_ops.records set body=body||${tx.json({planState:'Requested',requestKey:randomUUID()})}::jsonb where kind='deals' and id=${r.sale}`
  await tx`update applepai_ops.salon_owners set plan=${tx.json(plan)},activity_at=now() where sale=${r.sale}`
  await notifyOwner(tx,r.sale,'Purchase request sent to Admin','Purchase')
 }else if(b.op==='read'){
  await tx`update applepai_ops.salon_owners set read_at=now() where sale=${r.sale} and notifications->0->>'id'=${b.latest}`
  return {saved:true}
 }else if(b.op==='checkout'){
  check(r.approved_at&&deal.ownerRequired&&deal.planConfirmed&&r.invoice.amount===deal.approvedTotal&&r.plan?.total===deal.approvedTotal&&!r.invoice.paymentReview&&(testOnline||enabled())&&!paid&&!deal.paymentHold&&!deal.captured,409)
  if(testOnline)return ownerTestLink(tx,r.sale,r.invoice.amount)
  await tx`insert into applepai_ops.checkout(sale) values(${r.sale}) on conflict do nothing`
  const [row]=await tx`select link from applepai_ops.checkout where sale=${r.sale} and payment_id is null`
  check(row,409)
  return row
 }else if(b.op==='requirements'){
  const content=submission(b,clean)
  const config=r.requirements._build||{}
  check((config.submittedAt||'')===(b.previous||''),409)
  content._build={...config,submittedAt:new Date().toISOString()}
  if(project&&paid){
   await developmentNotice(tx,project,'Salon requirements submitted · Open PRD')
   const admins=await tx`select id from applepai_ops.records where kind='users' and body->>'role'='Admin' and body->>'status'='Active'`
   for(const {id:recipient} of admins){
    const id=randomUUID()
    await tx`insert into applepai_ops.records(kind,id,body,position) values('alerts',${id},${tx.json({id,recipient,date:businessDate(),at:content._build.submittedAt,sale:r.sale,page:'Notifications',text:r.lead.name+' · Requirements received'})},-1)`
   }
  }
  await tx`update applepai_ops.salon_owners set activity_at=now(),requirements=${tx.json(content)} where sale=${r.sale}`
 }else if(b.op==='image'){
  check(mediaKinds.includes(b.category))
  const caption=clean(b.caption||'',120)
  check(r.images.length<20&&typeof b.file==='string'&&b.file.length<2800000&&/^data:image\/(jpeg|png|webp);base64,[\w+/=]+$/.test(b.file))
  const config=new URL(process.env.CLOUDINARY_URL)
  cloud.config({cloud_name:config.hostname,api_key:decodeURIComponent(config.username),api_secret:decodeURIComponent(config.password),secure:true})
  const asset=await cloud.uploader.upload(b.file,{asset_folder:'applepai/business/owners/'+user.id,type:'authenticated',resource_type:'image',allowed_formats:['png','jpg','jpeg','webp'],public_id:randomUUID(),overwrite:false})
  const url=asset.secure_url.replace(/\/s--[\w-]+--\//,'/')
  imageUrls({images:[{url}]})
  await tx`update applepai_ops.salon_owners set activity_at=now(),images=${tx.json([...r.images,{url,category:b.category,caption}])} where sale=${r.sale}`
 }else if(b.op==='handover'){
  check(b.confirm===true&&paid&&dispatched&&handover?.links?.length===4&&project.status==='Completed'&&r.approved_at&&!r.confirmed_at&&!deal.handoverVerified,409)
  const rows=await readWorkspace(tx)
  const db=assemble(structuredClone(rows),{})
  const sale=db.s.deals.find(s=>s.id===r.sale)
  sale.handoverVerified=true
  reconcile(db)
  check(sale.paidAt,409)
  const p=db.d.projects.find(x=>x.id===project.id)
  p.handover.confirmedDate=businessDate()
  await tx`update applepai_ops.salon_owners set setup_at=coalesce(setup_at,now()),confirmed_at=now(),verified_at=now(),verified_by=${'owner:'+user.id} where sale=${r.sale}`
  await sync(tx,db,rows)
  await developmentNotice(tx,p,'Handover confirmed by the salon account')
  await saleAlert(tx,sale,'Handover complete · Review pending payouts')
  await notifyOwner(tx,r.sale,'Handover complete. Your month of free support has started.','Delivery')
 }else if(b.op==='confirm'){
  check(!dispatched,409)
  check(paid&&handover&&r.setup_at&&!r.confirmed_at&&b.confirm===true,409)
  const [confirmed]=await tx`update applepai_ops.salon_owners set confirmed_at=now() where sale=${r.sale} returning confirmed_at`
  project.handover.confirmedDate=businessDate(new Date(confirmed.confirmed_at))
  await developmentNotice(tx,project,'Owner confirmed handover')
 }else if(b.op==='bug'){
  const title=clean(b.title,120),description=clean(b.description,2000)
  check(paid&&handover&&r.confirmed_at&&title&&description&&r.tickets.length<100)
  const charge=!!until&&businessDate()>=until
  check(!charge||b.quote===true,409)
  check(!r.tickets.some(t=>t.title===title&&t.description===description),409)
  const ticket={id:randomUUID(),title,description,date:businessDate(),paid:charge}
  if(!charge){
   const bug={id:randomUUID(),title,description,priority:'Normal',due:'',reportedAt:Date.now(),date:businessDate(),stage:project.status,reportedBy:'Salon owner',ownerTicket:ticket.id}
   ticket.bug=bug.id
   project.bugs=[bug,...(project.bugs||[])]
  }
  await developmentNotice(tx,project,(charge?'Quote requested · ':'Bug reported · ')+title)
  await notifyOwner(tx,r.sale,'Report submitted · '+title,'Support')
  await tx`update applepai_ops.salon_owners set activity_at=now(),tickets=${tx.json([ticket,...r.tickets])} where sale=${r.sale}`
 }else check(false,400)
 if(['requirements','image'].includes(b.op)){
  const text=b.op==='image'?'Salon photo uploaded':'Requirements updated'
  await developmentNotice(tx,project,text)
  await notifyOwner(tx,r.sale,text,'Requirements')
 }
 if(b.op==='confirm')await notifyOwner(tx,r.sale,'Handover confirmed. Admin will verify by phone.','Delivery')
 await changed(tx)
 return {saved:true}
}
export default async function handler(req,res){
 res.setHeader('Cache-Control','private, no-store')
 try{
  check(req.method==='POST'&&req.headers['content-type']?.startsWith('application/json'),400)
  const b=req.body
  pool??=postgres(process.env.DATABASE_URL,{prepare:false,ssl:'require',max:2,idle_timeout:10})
  let user
  if(!['validate','send','verify','password'].includes(b.op)){
   const token=req.headers.authorization?.match(/^Bearer (.+)$/)?.[1]
   check(token,401)
   const {data}=await auth().getUser(token)
   user=data?.user
   check(user?.email_confirmed_at,401)
  }
  const result=await pool.begin(async tx=>{
   if(!user)return onboarding(tx,b)
   const claims=JSON.parse(Buffer.from(req.headers.authorization.split('.')[1],'base64url'))
   const [session]=await tx`select 1 from auth.sessions where id=${claims.session_id} and user_id=${user.id}`
   check(session,401)
   return workspace(tx,b,user)
  })
  res.status(200).json(result)
 }catch(e){
  const code=e.status|| (e.code==='23505'?409:500)
  res.status(code).json({error:({401:'Please sign in again.',403:'Check your invitation, account or verification code.',409:'Details changed or already saved. Refresh to check.',422:'Check the information entered.',429:'Wait a minute before requesting another code.',503:'Email delivery unavailable. Contact ApplePai.'})[code]||'Could not complete the request. Please try again.'})
 }
}
