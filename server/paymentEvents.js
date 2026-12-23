import {check,assemble} from './domain.js'
import {reconcile} from '../src/features/business.js'
import {checkout,verifySignature,gateway} from './checkout.js'

export function signedEvent(raw,signature,secret){
  verifySignature(raw,signature,secret)
  const {event,payload}=JSON.parse(raw.toString())
  const payment=payload?.payment?.entity
  if(['payment.captured','order.paid','payment.failed'].includes(event)){
    if(!payment?.order_id)return null
    return {op:'hook',event,payment:payment.id,order:payment.order_id}
  }
  const entity=event==='payment.dispute.created'?payload?.dispute?.entity:
    ['refund.created','refund.processed'].includes(event)?payload?.refund?.entity:null
  if(!entity)return null
  check(/^pay_[a-zA-Z0-9]+$/.test(entity.payment_id)&&typeof entity.id==='string'&&entity.id.length<=100,400)
  return {event,id:entity.id,payment:entity.payment_id,order:payment?.id===entity.payment_id?payment.order_id:null}
}

// Called inside the webhook transaction. Never issue refunds or assume the
// disputed amount was lost. Preserve the original receipts for reconciliation.
export async function processEvent(sql,event){
  if(event.op==='hook')return checkout(sql,event)
  if(!event.order){
    const payment=await gateway('payments/'+event.payment)
    check(payment.id===event.payment,409)
    event.order=payment.order_id
  }
  if(!event.order)return
  const [row]=await sql`select sale,payment_id from applepai_ops.checkout where order_id=${event.order} for update`
  if(!row||row.payment_id&&row.payment_id!==event.payment)return
  return holdPayment(sql,row,event)
}

export async function holdPayment(sql,row,event){
  await sql`select revision from applepai_ops.workspace where singleton for update`
  const records=await sql`select kind,body from applepai_ops.records
    where (kind in ('invoices','deals') and id=${row.sale})
    or (kind in ('payments','projects') and body->>'sale'=${row.sale})
    or (kind='requests' and body->>'status'='Pending')`
  const db=assemble(records,{})
  const invoice=db.a.invoices[0]
  check(invoice&&db.s.deals.length,409)
  const history=invoice.gatewayEvents||[]
  if(history.some(x=>x.id===event.id&&(x.event===event.event||x.event==='refund.processed')))return
  const notice={event:event.event,id:event.id,payment:event.payment,at:new Date().toISOString()}
  invoice.gatewayEvents=[...history,notice]
  invoice.paymentReview=notice
  db.s.deals[0].paymentHold=true
  const previous=records.map(r=>JSON.stringify(r.body))
  reconcile(db)
  for(const [i,r] of records.entries()){
    if(r.kind!=='invoices'&&JSON.stringify(r.body)===previous[i]&&r.kind!=='deals')continue
    await sql`update applepai_ops.records set body=${sql.json(r.body)} where kind=${r.kind} and id=${r.body.id}`
  }
  await sql`update applepai_ops.workspace set revision=revision+1 where singleton`
}
