import {createHmac,timingSafeEqual,randomUUID} from 'node:crypto'
import {orderSummary} from './orderSummary.js'
import {check} from './domain.js'
import {CRM} from '../src/features/business.js'
import {businessDate} from '../src/features/projectRules.js'
import {notifyOwner} from './ownerUpdates.js'
import {paymentMode} from './paymentMode.js'
const env=process.env
export const amount=CRM.price*100
export function enabled(){
 return paymentMode()!=='disabled'
}
export function verifySignature(raw,signature,key){
 check(key&&typeof signature==='string'&&/^[a-f0-9]{64}$/i.test(signature),403)
 const expected=createHmac('sha256',key).update(raw).digest()
 check(timingSafeEqual(expected,Buffer.from(signature,'hex')),403)
}
export function captured(payment,order,expected=amount){
 return !!order&&payment?.order_id===order&&/^pay_[a-zA-Z0-9]+$/.test(payment.id)&&payment.amount===expected&&
 payment.currency==='INR'&&payment.status==='captured'&&payment.captured===true&&!payment.amount_refunded
}
export async function gateway(path,body,credentials=env){
 const res=await fetch('https://api.razorpay.com/v1/'+path,{method:body?'POST':'GET',signal:AbortSignal.timeout(9000),
 headers:{Authorization:'Basic '+Buffer.from(credentials.RAZORPAY_KEY_ID+':'+credentials.RAZORPAY_KEY_SECRET).toString('base64'),'Content-Type':'application/json'},
 body:body?JSON.stringify(body):undefined})
 check(res.ok,502)
 return res.json()
}
export async function shareLink(sql,view,me,id){
 const data=me.role==='Admin'?view.s:view
 check(['Admin','Distributor','Partner'].includes(me.role)&&data.deals.some(x=>x.id===id&&!x.ownerRequired&&x.status==='Approved'&&!x.paidAt),403)
 await sql`insert into applepai_ops.checkout(sale) values(${id}) on conflict do nothing`
 const [row]=await sql`select link from applepai_ops.checkout where sale=${id} and payment_id is null`
 check(row,409)
 const current=await detail(sql,id)
 check(!current.invoice.paymentReview&&!current.invoice.paidAt,409)
 return {link:row.link,test:paymentMode()==='test'}
}
async function detail(sql,id){
 const [r]=await sql`select l.body as lead, i.body as invoice, s.body as deal,
   exists(select 1 from applepai_ops.records where kind='receipts' and body->>'invoice'=${id} and body->>'status'<>'Rejected') as has_receipt
   from applepai_ops.records s join applepai_ops.records l on l.kind='leads' and l.id=s.body->>'lead'
   join applepai_ops.records i on i.kind='invoices' and i.id=s.id where s.kind='deals' and s.id=${id}`
 check(r&&r.deal.status==='Approved'&&r.invoice.amount===(r.deal.approvedTotal??CRM.price),404)
 return r
}
export async function checkout(sql,body){
 const hook=body.op==='hook'
 check(enabled()||body.op==='status',503)
 check(hook||typeof body.link==='string'&&/^[a-f0-9-]{36}$/.test(body.link),404)
 // Serialize creation with manual receipts, without holding the business lock during status polling.
 if(body.op==='order'){
   const [known]=await sql`select order_id from applepai_ops.checkout where link=${body.link}`
   check(known,404)
   if(!known.order_id)await sql`select revision from applepai_ops.workspace where singleton for update`
 }
 const [row]=await sql`select * from applepai_ops.checkout where ${hook?sql`order_id=${body.order}`:sql`link=${body.link}`} for update`
 if(hook&&!row)return {ignored:true}
 check(row,404)
 const {lead,invoice,has_receipt,deal}=await detail(sql,row.sale)
 if(!hook&&body.op==='order'&&deal.ownerRequired)
   check(deal.planConfirmed&&deal.approvedTotal===invoice.amount&&!deal.paymentHold,409)
 const amount=invoice.amount*100
 const [owner]=deal.ownerRequired&&!hook?await sql`select plan from applepai_ops.salon_owners where sale=${row.sale} and approved_at is not null`:[]
 const info={summary:orderSummary(owner?.plan,invoice.amount),ownerPlan:!!deal.ownerRequired,test:paymentMode()==='test'||invoice.testPayment===true,salon:lead.name,owner:lead.owner,phone:lead.phone,amount:invoice.amount,invoice:row.sale}
 if(invoice.paymentReview)return {...info,status:'review'}
 if(row.payment_id)return {...info,status:'paid',reference:row.payment_id,date:row.paid_at}
 if(body.op==='status'&&(invoice.paidAt||has_receipt||!enabled())){
   const [totals]=await sql`select coalesce(sum((body->>'amount')::numeric) filter(where body->>'status'='Verified'),0) as received,
      count(*) filter(where body->>'status'='Pending') as pending
      from applepai_ops.records where kind='receipts' and body->>'invoice'=${row.sale}`
   const balance=invoice.amount-Number(totals.received)
   return {...info,phone:'•••• '+String(lead.phone).slice(-4),balance,
     status:invoice.paidAt&&balance===0?'confirmed':Number(totals.pending)||balance===0||row.order_id?'pending':'manual'}
 }
 check(!invoice.paidAt&&!has_receipt,409)
 if(body.op==='order'&&!row.order_id){
   const result=await gateway('orders',{amount,currency:'INR',receipt:row.link,partial_payment:false})
   check(result.amount===amount&&result.currency==='INR'&&/^order_[a-zA-Z0-9]+$/.test(result.id),502)
   row.order_id=result.id
   await sql`update applepai_ops.checkout set order_id=${result.id} where sale=${row.sale}`
 }

 if(!row.order_id)return {...info,status:'ready'}
 let payment
 if(hook||body.op==='verify'){
   check(/^pay_[a-zA-Z0-9]+$/.test(body.payment),400)
   if(!hook)verifySignature(row.order_id+'|'+body.payment,body.signature,env.RAZORPAY_KEY_SECRET)
   payment=await gateway('payments/'+body.payment)
   check(payment.id===body.payment&&payment.order_id===row.order_id,409)
 }else{
   const {items}=await gateway('orders/'+row.order_id+'/payments')
   payment=items.find(p=>captured(p,row.order_id,amount))||items.find(p=>p.status==='authorized')||items.find(p=>p.status!=='failed')||items[0]
 }
 if(body.op==='order'&&(!payment||payment.status==='failed'))return {...info,status:'ready',order:row.order_id,key:env.RAZORPAY_KEY_ID}
 if(hook&&body.event!=='payment.failed')check(captured(payment,row.order_id,amount),409)
 if(!captured(payment,row.order_id,amount))return {...info,status:!payment?'ready':payment.status==='failed'?'failed':'pending'}
 // Lock only while posting the verified receipt. Recheck any concurrent manual payment.
 await sql`select revision from applepai_ops.workspace where singleton for update`
 const latest=await detail(sql,row.sale)
 check(!latest.invoice.paymentReview&&!latest.deal.paymentHold&&latest.invoice.amount===invoice.amount&&!latest.has_receipt&&!latest.invoice.paidAt,409)
 const id=randomUUID(),date=businessDate()
 const receipt={test:info.test,id,invoice:row.sale,amount:invoice.amount,reference:payment.id,status:'Verified',date,verified:true,verifiedAt:date,provider:'Razorpay'}
 await sql`insert into applepai_ops.records(kind,id,body,position) values('receipts',${id},${sql.json(receipt)},-1)`
 const [result]=await sql`update applepai_ops.checkout set payment_id=${payment.id},paid_at=now() where sale=${row.sale} returning paid_at`
 if(deal.ownerRequired)await notifyOwner(sql,row.sale,(info.test?'Test payment':'Payment')+' received · Awaiting Admin confirmation','Purchase')
 if(info.test)await sql`update applepai_ops.records set body=body||'{"testPayment":true}'::jsonb where kind='invoices' and id=${row.sale}`
 await sql`update applepai_ops.records set body=body||'{"captured":true}'::jsonb where kind='deals' and id=${row.sale}`
 await sql`update applepai_ops.workspace set revision=revision+1 where singleton`
 return {...info,status:'paid',reference:payment.id,date:result.paid_at}
}
