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
import {businessDate} from '../src/features/projectRules.js'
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
async function onboarding(tx,b){
 if(b.op==='password'){
  check(uuid(b.ticket)&&validPassword(b.password))
  await tx`select revision from applepai_ops.workspace where singleton for update`
  const [r]=await tx`select * from applepai_ops.salon_owners where ticket_hash=${hash(b.ticket)} and ticket_until>now() and sale in (select id from applepai_ops.records where kind='deals' and body->>'status'='Approved') for update`
  check(r&&(!r.owner_id||r.owner_id===r.ticket_uid),403)
  const [user]=await tx`select id from auth.users where id=${r.ticket_uid} and lower(email)=${r.ticket_email} and email_confirmed_at is not null
    and not exists(select 1 from applepai_ops.identities where user_id=${r.ticket_uid})`
  check(user,403)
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
 const [r]=await tx`select o.* from applepai_ops.salon_owners o join applepai_ops.records d on d.kind='deals' and d.id=o.sale where d.body->>'status'='Approved'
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
async function workspace(tx,b,user){
 if(b.op!=='load')await tx`select revision from applepai_ops.workspace where singleton for update`
 const [r]=await tx`select o.*,d.body deal,l.body lead,i.body invoice,p.body project from applepai_ops.salon_owners o
 join applepai_ops.records d on d.kind='deals' and d.id=o.sale
 join applepai_ops.records l on l.kind='leads' and l.id=d.body->>'lead'
 join applepai_ops.records i on i.kind='invoices' and i.id=o.sale
 left join applepai_ops.records p on p.kind='projects' and p.body->>'sale'=o.sale
 where o.owner_id=${user.id} and o.email=${user.email} and d.body->>'status'='Approved'`
 check(r,403)
 const {deal,project}=r
 const paid=!!deal.paidAt&&!deal.paymentHold
 const simulation=ownerSimulator()&&deal.ownerRequired&&!!r.approved_at&&!paid&&!deal.captured&&!deal.paymentHold&&!r.invoice.paymentReview
 const testOnline=simulation&&['load','checkout'].includes(b.op)&&!!(await testKeys(tx))
 const handover=paid?project?.handover:null
 const until=handover&&r.confirmed_at?supportUntil(businessDate(new Date(r.confirmed_at))):null
 if(b.op==='load'){
  const receipts=await tx`select body->>'date' date,body->>'reference' reference,body->>'amount' amount,body->'test' test from applepai_ops.records where kind='receipts' and body->>'invoice'=${r.sale} and body->>'status'='Verified'`
  const [{rates}]=await tx`select rates from applepai_ops.owner_pricing where singleton`
  const [attempt]=testOnline?await tx`select paid_at,review from applepai_ops.owner_test_checkout where sale=${r.sale}`:[]
  return {simulation:testOnline,testComplete:!!attempt?.paid_at,testReview:!!attempt?.review,rates,notifications:r.notifications,readAt:r.read_at,visit:r.visit,salon:r.lead.name,owner:r.lead.owner,id:r.sale,amount:r.invoice.amount,date:r.invoice.date,paid,paidAt:deal.paidAt,review:!!deal.paymentHold,captured:deal.captured,receipts,plan:r.plan,approved:r.approved_at,
    online:testOnline||enabled(),test:testOnline||!!r.invoice.testPayment||(!paid&&paymentMode()==='test'),requirements:r.requirements,images:imageUrls(r),status:project?.status,handover,until,free:!!handover&&(!until||businessDate()<until),setup:r.setup_at,confirmed:r.confirmed_at,verified:r.verified_at,
    tickets:r.tickets.map(t=>{const bug=project?.bugs?.find(x=>x.id===t.bug);return {...t,status:bug?.closedAt?'Resolved':bug?.fixedAt?'Under review':bug?'Assigned':t.paid?'Quote requested':'Reported'}})}
 }
 if(b.op==='plan'){
  check(!r.approved_at&&!paid&&validPlan(b),409)
  const [{rates}]=await tx`select rates from applepai_ops.owner_pricing where singleton`
  const plan=quote(b,rates)
  check(plan&&plan.total===b.total&&!paid&&!deal.captured,409)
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
  const content={services:clean(b.services,10000),website:clean(b.website,10000)}
  await tx`update applepai_ops.salon_owners set activity_at=now(),requirements=${tx.json(content)} where sale=${r.sale}`
 }else if(b.op==='image'){
  check(r.images.length<20&&typeof b.file==='string'&&b.file.length<2800000&&/^data:image\/(jpeg|png|webp);base64,[\w+/=]+$/.test(b.file))
  const config=new URL(process.env.CLOUDINARY_URL)
  cloud.config({cloud_name:config.hostname,api_key:decodeURIComponent(config.username),api_secret:decodeURIComponent(config.password),secure:true})
  const asset=await cloud.uploader.upload(b.file,{asset_folder:'applepai/business/owners/'+user.id,type:'authenticated',resource_type:'image',allowed_formats:['png','jpg','jpeg','webp'],public_id:randomUUID(),overwrite:false})
  const url=asset.secure_url.replace(/\/s--[\w-]+--\//,'/')
  imageUrls({images:[{url}]})
  await tx`update applepai_ops.salon_owners set activity_at=now(),images=${tx.json([...r.images,{url}])} where sale=${r.sale}`
 }else if(b.op==='confirm'){
  check(paid&&handover&&r.setup_at&&!r.confirmed_at&&b.confirm===true,409)
  const [confirmed]=await tx`update applepai_ops.salon_owners set confirmed_at=now() where sale=${r.sale} returning confirmed_at`
  project.handover.confirmedDate=businessDate(new Date(confirmed.confirmed_at))
  await developmentNotice(tx,project,'Owner confirmed handover')
 }else if(b.op==='bug'){
  const title=clean(b.title,120),description=clean(b.description,2000)
  check(paid&&handover&&title&&description&&r.tickets.length<100)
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
