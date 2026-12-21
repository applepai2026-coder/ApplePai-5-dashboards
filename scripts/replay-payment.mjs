// Signed local replay of a captured Razorpay TEST payment. No gateway writes.
import {readFileSync} from 'node:fs'
import {parseEnv} from 'node:util'
import {createHmac,randomBytes} from 'node:crypto'
import {createServer} from 'node:http'
import {once} from 'node:events'
import assert from 'node:assert/strict'
import {checkoutFixture} from './checkoutFixture.js'
import {serveCheckout} from '../api/checkout.js'
import {gateway,captured} from '../server/checkout.js'
import {paymentMode} from '../server/paymentMode.js'
import {assemble,scope,merge} from '../server/domain.js'
import {approveSale,ledger} from '../src/features/admin/model.js'
import {markPaid,approveDelivery} from '../src/features/business.js'
import {businessDate} from '../src/features/projectRules.js'

const id=process.argv[2]
assert(/^pay_[a-zA-Z0-9]+$/.test(id),'Supply one test payment ID')
const keys=parseEnv(readFileSync('.env.razorpay-test','utf8'))
const secret=randomBytes(32).toString('hex')
delete process.env.VITE_SUPABASE_URL
Object.assign(process.env,{APPLEPAI_PAYMENT_MODE:'test',APPLEPAI_CHECKOUT_ENABLED:'true',DATABASE_URL:'memory:checkout',
 RAZORPAY_KEY_ID:keys.RAZORPAY_KEY_ID||'',RAZORPAY_KEY_SECRET:keys.RAZORPAY_KEY_SECRET||'',RAZORPAY_WEBHOOK_SECRET:secret})
assert.equal(paymentMode(),'test')
const payment=await gateway('payments/'+id)
assert(payment.id===id&&captured(payment,payment.order_id))
const order=await gateway('orders/'+payment.order_id)
assert(order.status==='paid'&&order.amount_paid===6000000&&order.currency==='INR')
const {database,pg,sql}=await checkoutFixture()
const server=createServer((req,res)=>serveCheckout(req,res,database))
server.listen(0,'127.0.0.1')
await once(server,'listening')
async function send(event,valid=true){
 const raw=JSON.stringify({event,payload:{payment:{entity:{id,order_id:order.id}},dispute:{entity:{id:'disp_local',payment_id:id}}}})
 const sig=createHmac('sha256',valid?secret:'invalid').update(raw).digest('hex')
 const res=await fetch('http://127.0.0.1:'+server.address().port+'/api/checkout',{method:'POST',headers:{'x-razorpay-signature':sig},body:raw})
 assert.equal(res.status,valid?200:403,event+' '+res.status)
}
try{
 const member=(role,id)=>({role,id,status:'Active',name:id,email:id+'@example.invalid'})
 const admin=member('Admin','admin'),dev=member('Developer','dev'),dist=member('Distributor','dist'),rep={...member('Partner','rep'),team:'team'}
 const db=assemble([],{})
 db.a.users=[admin,dist,dev]
 db.s.teams=[{id:'team',distributor:'dist'}]
 db.s.partners=[rep]
 db.s.leads=[{id:'lead',name:'Test salon',team:'team',partner:'rep'}]
 db.s.deals=[{id:'sale',lead:'lead',partner:'rep',team:'team',price:60000,status:'Pending'}]
 approveSale(db,db.s.deals[0])
 for(const kind of ['invoices','leads','deals','payments'])for(const row of db.s[kind]||db.a[kind])
   await sql`insert into applepai_ops.records(kind,id,body,position) values(${kind},${row.id},${sql.json(row)},0)`
 await sql`insert into applepai_ops.checkout(sale,order_id) values('sale',${order.id})`
 await send('payment.captured',false)
 assert.equal((await sql`select id from applepai_ops.records where kind='receipts'`).length,0)
 await Promise.all([send('payment.captured'),send('order.paid'),send('payment.captured')])
 const read=async()=>assemble(await sql`select kind,body from applepai_ops.records`,{})
 let state=await read()
 state.a.users=db.a.users
 state.s.teams=db.s.teams
 state.s.partners=db.s.partners
 const receipts=scope(state,admin,{}).a.receipts
 assert(receipts.length===1&&receipts[0].test&&receipts[0].reference===id&&receipts[0].amount===60000)
 for(const who of [dist,rep]){
  const view=scope(state,who,{})
  assert(view.deals[0].captured&&!view.deals[0].paidAt)
  assert.equal(view.payments[0].eligible+view.payments[0].partnerEligible,0)
 }
 assert.equal(scope(state,dev,{}).projects.length,0)
 const save=fn=>{const next=structuredClone(state);fn(next);state=merge(state,admin,{},next)}
 save(x=>markPaid(x,x.a.invoices[0],businessDate()))
 assert.equal(scope(state,dist,{}).payments[0].eligible,3000)
 assert.equal(scope(state,rep,{}).payments[0].partnerEligible,7000)
 const job={sale:'sale',id:'work',name:'Test',developer:'dev',fee:10000,status:'New assignment',payment:'Estimated',steps:[{title:'Build'}],events:[],blockers:[],deliveries:[],transactions:[],credentials:[]}
 save(x=>x.d.projects.push(job))
 const work=fn=>{const view=structuredClone(scope(state,dev,{}));fn(view.projects[0]);state=merge(state,dev,{},view)}
 work(p=>p.status='In progress')
 work(p=>{p.steps[0].done=true;p.deliveries.push({date:businessDate(),notes:'Test delivery'});p.status='Submitted'})
 save(x=>approveDelivery(x.d.projects[0],businessDate()))
 assert.equal(ledger(state).find(l=>l.role==='Developer').available,10000)
 assert.equal(scope(state,dev,{}).projects[0].payment,'Eligible')
 console.log('Verified test capture, invalid signature rejection, concurrent replay, single receipt, Admin confirmation, Distributor 3000, Partner 7000 and Developer 10000 after delivery')
 if(process.env.PLAYWRIGHT_PATH)await (await import('./payment-views.mjs')).checkViews(state)
 await send('payment.dispute.created')
 assert((await read()).a.invoices[0].paymentReview)
 console.log('Local dispute hold passed')
}finally{server.close();await pg.close()}
