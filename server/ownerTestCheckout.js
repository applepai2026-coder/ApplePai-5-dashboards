import {orderSummary} from './orderSummary.js'
import {check} from './domain.js'
import {gateway,captured,verifySignature} from './checkout.js'
import {signedEvent,holdPayment} from './paymentEvents.js'
import {notifyOwner,saleAlert} from './ownerUpdates.js'

export async function testKeys(sql){
  const [row]=await sql`select decrypted_secret from vault.decrypted_secrets where name='applepai_owner_test'`
  if(!row)return null
  const keys=JSON.parse(row.decrypted_secret)
  if(!/^rzp_test_[A-Za-z0-9]+$/.test(keys.RAZORPAY_KEY_ID)||!keys.RAZORPAY_KEY_SECRET||!keys.RAZORPAY_WEBHOOK_SECRET)return null
  return keys
}

export async function ownerTestLink(sql,sale,amount){
  const [existing]=await sql`select link,amount from applepai_ops.owner_test_checkout where sale=${sale}`
  if(existing){check(existing.amount===amount,409);return {link:existing.link}}
  const [row]=await sql`insert into applepai_ops.owner_test_checkout(sale,amount) values(${sale},${amount})
    on conflict(sale) do update set sale=excluded.sale
    where owner_test_checkout.amount=excluded.amount returning link`
  check(row,409)
  return row
}

import {randomUUID} from 'node:crypto'
import {businessDate} from '../src/features/projectRules.js'

// Call inside the checkout transaction with the gateway row locked.
export async function postTestPurchase(sql,row){
  check(row.payment_id&&row.order_id&&row.paid_at&&!row.review,409)
  await sql`select revision from applepai_ops.workspace where singleton for update`
  const [plan]=await sql`select d.body deal,i.body invoice from applepai_ops.salon_owners o
    join applepai_ops.records d on d.kind='deals' and d.id=o.sale
    join applepai_ops.records i on i.kind='invoices' and i.id=o.sale
    where o.sale=${row.sale} and o.owner_id is not null and o.approved_at is not null and o.plan->>'total'=${String(row.amount)}`
  const {invoice:i,deal:d}=plan||{}
  check(d?.status==='Approved'&&d.ownerRequired&&d.planConfirmed&&d.approvedTotal===row.amount&&i.amount===row.amount,409)
  // A merchant review receives the simulated receipt only. Never post it to the ledger.
  if(d.reviewOnly===true)return false
  if(i.testPayment&&d.testPayment&&i.paidAt&&d.paidAt)return false
  check(!i.paidAt&&!d.paidAt&&!d.captured&&!d.paymentHold&&!i.paymentReview,409)
  check(!(await sql`select id from applepai_ops.records where kind='receipts' and
    (body->>'reference'=${row.payment_id} or (body->>'invoice'=${row.sale} and body->>'status'<>'Rejected'))`).length,409)
  const date=businessDate(new Date(row.paid_at)),id=randomUUID()
  const receipt={id,test:true,invoice:row.sale,amount:row.amount,reference:row.payment_id,status:'Verified',date,verified:true,verifiedAt:date,provider:'Razorpay'}
  await sql`insert into applepai_ops.records(kind,id,body,position) values('receipts',${id},${sql.json(receipt)},-1)`
  await sql`update applepai_ops.records set body=body||${sql.json({paidAt:date,testPayment:true,captured:true})}::jsonb where kind='deals' and id=${row.sale}`
  await sql`update applepai_ops.records set body=body||${sql.json({paidAt:date,testPayment:true})}::jsonb where kind='invoices' and id=${row.sale}`
  await sql`update applepai_ops.records set body=body||'{"lockReason":"Awaiting verified handover"}'::jsonb where kind='payments' and body->>'sale'=${row.sale}`
  await saleAlert(sql,d,'TEST purchase · ₹'+row.amount.toLocaleString('en-IN')+' · No funds transferred')
  await notifyOwner(sql,row.sale,'Test purchase confirmed. Track development in Delivery. No funds transferred.','Delivery')
  await sql`update applepai_ops.workspace set revision=revision+1 where singleton`
  return true
}

export async function simulate(sql,raw,signature){
  const keys=await testKeys(sql)
  check(keys,503)
  const b=signature?signedEvent(raw,signature,keys.RAZORPAY_WEBHOOK_SECRET):JSON.parse(raw.toString())
  if(!b)return {ignored:true}
  if(!signature)check(['order','verify','status'].includes(b.op)&&/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(b.link),400)
  if(signature&&!b.order)b.order=(await gateway('payments/'+b.payment,null,keys)).order_id
  const [row]=signature?
    await sql`select * from applepai_ops.owner_test_checkout where order_id=${b.order} for update`:
    await sql`select * from applepai_ops.owner_test_checkout where link=${b.link} for update`
  if(signature&&!row)return {ignored:true}
  check(row,404)
  if(signature&&b.op!=='hook'){
    if(row.payment_id&&row.payment_id!==b.payment)return {ignored:true}
    if(row.payment_id&&!row.review)await holdPayment(sql,row,b)
    await sql`update applepai_ops.owner_test_checkout set review=true where sale=${row.sale} and not review`
    if(!row.payment_id&&!row.review)await sql`update applepai_ops.workspace set revision=revision+1 where singleton`
    return {received:true}
  }
  const [plan]=await sql`select l.body->>'name' salon,o.plan as approved_plan from applepai_ops.salon_owners o
    join applepai_ops.records d on d.kind='deals' and d.id=o.sale
    join applepai_ops.records i on i.kind='invoices' and i.id=o.sale
    join applepai_ops.records l on l.kind='leads' and l.id=d.body->>'lead'
    where o.sale=${row.sale} and o.approved_at is not null and o.owner_id is not null
      and d.body->>'status'='Approved' and d.body->>'ownerRequired'='true' and d.body->>'planConfirmed'='true'
      and (${!!row.payment_id} or (coalesce(d.body->>'paidAt','')='' and coalesce(i.body->>'paidAt','')=''
      and d.body->>'captured' is distinct from 'true' and d.body->>'paymentHold' is distinct from 'true'
      and i.body->>'paymentReview' is null)) and i.body->>'amount'=${String(row.amount)}
      and o.plan->>'total'=i.body->>'amount' and d.body->>'approvedTotal'=i.body->>'amount'`
  check(plan,409)
  const info={summary:orderSummary(plan.approved_plan,row.amount),test:true,ownerPlan:true,simulation:true,amount:row.amount,invoice:row.sale,salon:plan.salon,owner:'Test customer',phone:''}
  if(row.review)return {...info,status:'review'}
  if(row.payment_id)return {...info,status:'paid',reference:row.payment_id,date:row.paid_at}
  const amount=row.amount*100
  if(!row.order_id&&b.op==='order'){
    const order=await gateway('orders',{amount,currency:'INR',receipt:row.link,partial_payment:false},keys)
    check(order.amount===amount&&order.currency==='INR'&&/^order_[a-zA-Z0-9]+$/.test(order.id),502)
    row.order_id=order.id
    await sql`update applepai_ops.owner_test_checkout set order_id=${order.id} where sale=${row.sale}`
  }
  if(!row.order_id)return {...info,status:'ready'}
  let payment
  if(signature||b.op==='verify'){
    check(/^pay_[a-zA-Z0-9]+$/.test(b.payment),400)
    if(!signature)verifySignature(row.order_id+'|'+b.payment,b.signature,keys.RAZORPAY_KEY_SECRET)
    payment=await gateway('payments/'+b.payment,null,keys)
    check(payment.id===b.payment&&payment.order_id===row.order_id,409)
  }else{
    const {items}=await gateway('orders/'+row.order_id+'/payments',null,keys)
    payment=items.find(p=>captured(p,row.order_id,amount))||items.find(p=>p.status!=='failed')||items[0]
  }
  if(!payment||payment.status==='failed'){
    if(b.op==='order')return {...info,status:'ready',order:row.order_id,key:keys.RAZORPAY_KEY_ID}
    return {...info,status:payment?'failed':'ready'}
  }
  if(!captured(payment,row.order_id,amount)){
    check(!signature||b.event==='payment.failed',409)
    return {...info,status:'pending'}
  }
  const [saved]=await sql`update applepai_ops.owner_test_checkout set payment_id=${payment.id},paid_at=now()
    where sale=${row.sale} returning paid_at`
  await postTestPurchase(sql,{...row,payment_id:payment.id,paid_at:saved.paid_at})
  return {...info,status:'paid',reference:payment.id,date:saved.paid_at}
}
