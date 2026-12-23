import {sellerPortal} from '../server/ownerPortal.js'
import {orderSummary} from '../server/orderSummary.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createHmac} from 'node:crypto'
import {checkoutFixture} from './checkoutFixture.js'
import {simulate,ownerTestLink,testKeys} from '../server/ownerTestCheckout.js'
import {paymentMode,ownerSimulator} from '../server/paymentMode.js'

test('Production is restricted to the owner simulation, even with live configuration',()=>{
 const env={VERCEL_ENV:'production',VERCEL_PROJECT_ID:'prj_uKCtd435qhyx7LWW2FIRHuRg2llN',
  VITE_SUPABASE_URL:'https://ztxacdiqmmihcjeawkwi.supabase.co',APPLEPAI_CHECKOUT_ENABLED:'true',
  APPLEPAI_PAYMENT_MODE:'live',RAZORPAY_KEY_ID:'rzp_live_fake',RAZORPAY_KEY_SECRET:'fixture',RAZORPAY_WEBHOOK_SECRET:'fixture'}
 assert(ownerSimulator(env))
 assert.equal(paymentMode(env),'disabled')
 assert(!ownerSimulator({...env,VERCEL_ENV:'preview'}))
})

test('Owner checkout uses approved total, records test capture once and posts a single labelled receipt to the shared workspace',async t=>{
 const {pg,sql}=await checkoutFixture()
 try{
 for(const m of ['202612290001_salon_owners','202612300001_owner_workflow','202612300003_owner_test_checkout','202612310001_owner_delivery'])
   await pg.exec(readFileSync('supabase/migrations/'+m+'.sql','utf8'))
 await pg.exec(`create schema vault; create table vault.decrypted_secrets(name text,decrypted_secret text);
 insert into auth.users values('11111111-1111-1111-1111-111111111111');
 insert into applepai_ops.salon_owners(sale,seller,owner_id,plan) values('s','rep','11111111-1111-1111-1111-111111111111','{"total":63000,"branches":"2–5 branches","years":3,"domain":3000,"database":0,"designCode":"AP0001","designFee":0}');
 insert into applepai_ops.records(kind,id,body,position) values
 ('invoices','s','{"id":"s","amount":63000}',0),('leads','l','{"name":"Test"}',0),
 ('deals','s','{"id":"s","status":"Approved","ownerRequired":true,"planConfirmed":true,"approvedTotal":63000,"lead":"l"}',0);`)
 assert.equal(await testKeys(sql),null)
 const keys={RAZORPAY_KEY_ID:'rzp_test_mock',RAZORPAY_KEY_SECRET:'fixture',RAZORPAY_WEBHOOK_SECRET:'webhook'}
 await sql`insert into vault.decrypted_secrets values('applepai_owner_test',${JSON.stringify(keys)})`
 const {link}=await ownerTestLink(sql,'s',63000)
 const call=(op,extra={})=>simulate(sql,Buffer.from(JSON.stringify({op,link,...extra})))
 await assert.rejects(call('order'),{status:409})
 await pg.exec('update applepai_ops.salon_owners set approved_at=now()')
 const before=await sql`select * from applepai_ops.records order by kind`
 const pay={id:'pay_mock',order_id:'order_mock',amount:6300000,currency:'INR',status:'captured',captured:true}
 t.mock.method(globalThis,'fetch',async(url,opts)=>{
   if(opts.method==='POST'){
     assert.equal(JSON.parse(opts.body).amount,6300000)
     return Response.json({id:pay.order_id,amount:pay.amount,currency:'INR'})
   }
   return Response.json(url.endsWith('/payments')?{items:[]}:pay)
 })
 const order=await call('order',{amount:1})
 assert.equal(order.order,pay.order_id)
 assert.deepEqual(order.summary,{base:60000,branches:'2–5 branches',years:3,domain:3000,database:0,designName:'Plum Atelier',designCode:'AP0001',designFee:0})
 await assert.rejects(call('verify',{payment:pay.id,signature:'bad'}),{status:403})
 const raw=Buffer.from(JSON.stringify({event:'payment.captured',payload:{payment:{entity:pay}}}))
 const sig=createHmac('sha256','webhook').update(raw).digest('hex')
 await assert.rejects(simulate(sql,raw,'bad'),{status:403})
 assert.equal((await simulate(sql,raw,sig)).status,'paid')
 assert.equal((await simulate(sql,raw,sig)).reference,pay.id)
 assert.equal((await call('order')).status,'paid')
 const db={s:{teams:[{id:'t',distributor:'dist'}],partners:[{id:'rep',name:'Partner'}],leads:[{id:'l',name:'Salon'}],
   deals:[{id:'s',partner:'rep',team:'t',lead:'l',ownerRequired:true,status:'Approved'}]},d:{projects:[]},a:{users:[]}}
 const portal=(role,id,stage)=>sellerPortal(sql,{role,id},{id:'s',action:stage===undefined?'deliveries':'advanceTest',stage},db,[],async()=>{})
 assert.equal((await portal('Admin','admin')).items[0].stage,0)
 assert.equal((await portal('Partner','rep')).items.length,1)
 assert.equal((await portal('Distributor','dist')).items.length,1)
 assert.equal((await portal('Distributor','other')).items.length,0)
 await assert.rejects(portal('Partner','rep',0),{status:403})
 for(const n of [0,1,2])await portal('Admin','admin',n)
 await assert.rejects(portal('Distributor','dist',3),{status:403})
 await portal('Partner','rep',3)
 await assert.rejects(portal('Partner','rep',3),{status:409})
 const rows=await sql`select * from applepai_ops.records order by kind`
 assert.equal(rows.length,before.length+1)
 assert(rows.find(r=>r.kind==='deals').body.testPayment)
 assert(rows.find(r=>r.kind==='invoices').body.paidAt)
 assert.equal(rows.find(r=>r.kind==='receipts').body.reference,pay.id)
 assert.equal((await sql`select notifications from applepai_ops.salon_owners`)[0].notifications.length,5)
 const refund=Buffer.from(JSON.stringify({event:'refund.processed',payload:{payment:{entity:pay},refund:{entity:{id:'rf_mock',payment_id:pay.id}}}}))
 await simulate(sql,refund,createHmac('sha256','webhook').update(refund).digest('hex'))
 assert.equal((await call('status')).status,'review')
 assert.equal((await sql`select body from applepai_ops.records where kind='deals'`)[0].body.paymentHold,true)
 await sql`update vault.decrypted_secrets set decrypted_secret=${JSON.stringify({...keys,RAZORPAY_KEY_ID:'rzp_live_mock'})}`
 await assert.rejects(call('order'),{status:503})
 }finally{await pg.close()}
})

test('checkout uses approved line items only when they reconcile with the invoice',()=>{
 const plan={total:85200,branches:'6–10 branches',years:2,domain:1200,database:20000,designCode:'NO4006',designFee:4000}
 assert.equal(orderSummary(plan,85200).designName,'Noir Reserve')
 assert.equal(orderSummary({total:63000},63000),null)
 assert.equal(orderSummary(plan,60000),null)
 assert.equal(orderSummary({...plan,domain:800},85200),null)
})
