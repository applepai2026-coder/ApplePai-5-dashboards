import {phase} from '../src/features/saleStatus.js'
import {randomUUID} from 'node:crypto'
import {businessDate,allocation} from '../src/features/projectRules.js'
import {CRM} from '../src/features/business.js'
import {check} from './domain.js'
import {notifyOwner} from './ownerUpdates.js'

export async function bank(sql,member,details){
 if(details){
  const {name,phone,upi}=details
  check(typeof name==='string'&&name.trim().length>=2&&name.length<=90&&typeof phone==='string'&&/^[6-9][0-9]{9}$/.test(phone)
    &&typeof upi==='string'&&/^[a-zA-Z0-9._-]{2,100}@[a-zA-Z0-9.-]{2,60}$/.test(upi))
  await sql`insert into applepai_ops.payout_details(member,details) values(${member},${sql.json({name:name.trim(),phone,upi})})
   on conflict(member) do update set details=excluded.details,updated_at=now()`
 }
 const [row]=await sql`select details from applepai_ops.payout_details where member=${member}`
 return row?.details||null
}

// A reusable referral is exchanged for a separate email-bound OTP attempt.
export async function referralAttempt(tx,b,email,key){
 const [parent]=await tx`select o.sale,o.email from applepai_ops.salon_owners o join applepai_ops.records d on d.kind='deals' and d.id=o.sale
   where o.referral_code=${b.invite} and o.registered_at is not null and d.body->>'status'='Approved' for update of o`
 if(!parent)return null
 if(b.op==='validate')return {valid:true}
 check(parent.email!==email,409)
 if(b.op==='send'){
  const [quota]=await tx`select count(*)::int n from applepai_ops.salon_owners where referred_by=${parent.sale} and sent_at>now()-interval '1 hour'`
  check(quota.n<20,429)
  await tx`insert into applepai_ops.salon_owners(sale,seller,referred_by) values(${key},'admin',${parent.sale}) on conflict(sale) do nothing`
 }
 const [attempt]=await tx`select * from applepai_ops.salon_owners where sale=${key} and referred_by=${parent.sale} and owner_id is null for update`
 check(attempt,409)
 return attempt
}

export async function createReferral(tx,r,profile){
 const [parent]=await tx`select o.seller,o.profile,o.referred_by,d.body deal,l.body lead from applepai_ops.salon_owners o
 join applepai_ops.records d on d.kind='deals' and d.id=o.sale
 join applepai_ops.records l on l.kind='leads' and l.id=d.body->>'lead'
 where o.sale=${r.referred_by} and o.owner_id is not null and d.body->>'status'='Approved'`
 check(parent&&profile.phone!==parent.profile?.phone&&profile.phone!==parent.lead.phone,409)
 check(!(await tx`select id from applepai_ops.records where kind='leads' and right(body->>'phone',10)=${profile.phone} limit 1`).length,409)
 const marketing=parent.deal.marketing
 const upstreamRole=parent.referred_by||parent.seller==='admin'||marketing==='admin'?null:marketing==='distributor'?'Distributor':'Partner'
 const created=businessDate(),id=r.sale
 const lead={id:randomUUID(),name:profile.salon,owner:profile.owner,phone:profile.phone,area:profile.address,city:'',branches:1,source:'Owner referral',adminSeller:true,status:'Interested',created}
 const deal={id,lead:lead.id,partner:'admin',marketing:'owner',referrer:r.referred_by,upstreamRole,
  upstream:upstreamRole?parent.seller:null,price:CRM.price,status:'Approved',created,product:CRM.name,scope:CRM.name,ownerRequired:true}
 const payment={id:randomUUID(),lead:lead.id,sale:id,partner:'admin',direct:true,created,paid:0,partnerPaid:0,partnerFunded:0,
  ...allocation(deal),eligible:0,partnerEligible:0,lockReason:'Awaiting full payment'}
 for(const [kind,body] of Object.entries({leads:lead,deals:deal,payments:payment,invoices:{id,lead:lead.id,date:created,amount:CRM.price}}))
  await tx`insert into applepai_ops.records(kind,id,body,position) values(${kind},${body.id},${tx.json(body)},-1)`
 await notifyOwner(tx,r.referred_by,profile.salon+' registered through your referral.','Refer & Earn')
}

export async function referrals(sql,id,owner=false){
 const result=await sql`select o.sale,coalesce(o.profile->>'salon',l.body->>'name') salon,
  o.verified_at,o.setup_at,o.confirmed_at,o.visit,d.body deal,proj.body->>'status' development,t.stage,
  parent.profile->>'salon' sponsor,o.registered_at,d.body->>'paidAt' paid_at,d.body->>'handoverVerified' verified,
  d.body->>'planConfirmed' approved,p.body payment,t.paid_at as simulated
  from applepai_ops.salon_owners o join applepai_ops.salon_owners parent on o.referred_by=parent.sale
  join applepai_ops.records d on d.kind='deals' and d.id=o.sale
  join applepai_ops.records l on l.kind='leads' and l.id=d.body->>'lead'
  join applepai_ops.records p on p.kind='payments' and p.body->>'sale'=o.sale
  left join applepai_ops.records proj on proj.kind='projects' and proj.body->>'sale'=o.sale
  left join applepai_ops.owner_test_checkout t on t.sale=o.sale and not t.review
  where o.registered_at is not null and d.body->>'status'='Approved'
   and (case when ${owner}::boolean then o.referred_by else d.body->>'upstream' end)=${id}
  order by o.registered_at desc`
 return result.map(r=>{
  const p=r.payment,amount=owner?p.partnerAmount:p.amount,received=owner?p.partnerPaid:p.paid
  const stage=r.simulated&&!r.paid_at&&!r.deal.paymentHold?['Purchased','Under development','Development ready','Ready for setup','Out for setup','Awaiting verification','Handover complete'][r.stage]:phase(r.deal,{status:r.development},r)
  return {id:r.sale,stage,paidAt:r.paid_at||r.simulated,verifiedAt:r.verified_at,hold:!!r.deal.paymentHold,salon:r.salon,sponsor:r.sponsor,amount:r.approved==='true'?amount:null,received,
    test:!!r.simulated||!!r.deal.testPayment,verified:r.verified==='true',status:received>=amount&&amount>0?2:r.paid_at||r.simulated?1:0}
 })
}
