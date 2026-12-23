import {processEvent} from '../server/paymentEvents.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import {assemble,scope,merge} from '../server/domain.js'
import {projectAction,handover} from '../server/projects.js'
import {approveSale,ledger,financial} from '../src/features/admin/model.js'
import {markPaid} from '../src/features/business.js'
import {businessDate,pipeline,plusWorkdays,distributorAmounts} from '../src/features/projectRules.js'
import {captured,amount,checkout} from '../server/checkout.js'
import {seal,reveal} from '../server/vault.js'
import {randomBytes} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {PGlite} from '@electric-sql/pglite'
import {shareLink} from '../server/checkout.js'
import {vault} from '../server/vault.js'

const admin={id:'admin',role:'Admin',status:'Active',email:'admin@example.invalid'}
const dist={...admin,id:'dist',role:'Distributor',email:'sales@example.invalid'}
const partner={...admin,id:'rep',role:'Partner',team:'team',email:'rep@example.invalid'}
const salon={action:'create',name:'Salon',owner:'Owner',phone:'9000000001',area:'West',branches:1,seller:'self'}
function fixture(){
 const db=assemble([],{})
 db.a.users=[admin,dist]
 db.s.teams=[{id:'team',distributor:dist.id}]
 db.s.partners=[partner]
 return db
}
function command(db,me,args){
 const next=structuredClone(db)
 projectAction(next,me,args,{})
 return merge(db,admin,{},next)
}
test('Website enquiry, assignment, partner boundaries and duplicate prevention',()=>{
 let db=fixture()
 db.a.enquiries.push({...salon,id:'web',salon:'Salon',name:'Owner',locality:'West',status:'New'})
 db=command(db,admin,{action:'convert',id:'web',seller:dist.id})
 const id=db.s.leads[0].id
 assert.equal(scope(db,dist,{}).leads.length,1)
 assert.equal(scope(db,partner,{}).leads.length,0)
 assert.throws(()=>command(db,admin,salon))
 assert.throws(()=>command(db,dist,{action:'assign',seller:'other',team:'team',id}))
 db=command(db,dist,{action:'assign',id,team:'team',seller:partner.id,date:businessDate()})
 assert.equal(scope(db,partner,{}).tasks[0].lead,id)
 assert.throws(()=>command(db,dist,{action:'assign',id,seller:'self'}))
 assert.throws(()=>command(db,partner,salon))
 assert.equal(pipeline(db.s)[0].stage,1)
})
for(const me of [dist,admin])test(me.role+' own sale through manual confirmation',()=>{
 let db=command(fixture(),me,salon)
 const id=db.s.leads[0].id
 db=command(db,me,{id,action:'meeting',date:businessDate(),time:'12:30'})
 assert.equal(pipeline(db.s)[0].stage,2)
 db=command(db,me,{id,action:'stage',status:'Interested',notes:'Demo complete'})
 db=command(db,me,{id,action:'quote',scope:'CRM'})
 const next=structuredClone(db)
 approveSale(next,next.s.deals[0])
 next.s.payments[0].direct=true
 db=merge(db,admin,{},next)
 assert.equal(pipeline(db.s)[0].stage,6)
 assert.throws(()=>markPaid(db,db.a.invoices[0],businessDate()))
 db.a.receipts.push({id:'receipt',invoice:db.a.invoices[0].id,status:'Verified',amount:60000,reference:'external',date:businessDate()})
 const confirmation=structuredClone(db)
 markPaid(confirmation,confirmation.a.invoices[0],businessDate())
 db=merge(db,admin,{},confirmation)
 assert.equal(pipeline(db.s)[0].stage,7)
 assert.equal(financial(db).profit,me===admin?60000:50000)
 assert.equal(financial(db).pending,me===admin?0:10000)
})
test('Partner sale direct transfers reconcile and never duplicate the marketing fee',()=>{
 const db=fixture()
 db.s.leads.push({...salon,id:'salon'})
 db.s.deals.push({id:'s',lead:'salon',price:60000,status:'Pending',partner:'rep',team:'team'})
 approveSale(db,db.s.deals[0])
 db.s.payments[0].direct=true
 db.a.receipts=[{invoice:'s',id:'paid',status:'Verified',amount:60000,reference:'external'}]
 markPaid(db,db.a.invoices[0],businessDate())
 assert.deepEqual(distributorAmounts(db.s.payments),[10000,7000,0,3000])
 const next=structuredClone(db)
 for(const l of ledger(db)){
   next.a.payouts.push({item:l.id,id:l.role,reference:l.role,amount:l.available})
 }
 Object.assign(next.s.payments[0],{partnerFunded:7000,partnerPaid:7000,paid:3000})
 assert.deepEqual(distributorAmounts(merge(db,admin,{},next).s.payments),[10000,0,7000,3000])
 next.a.payouts[0].reference=next.a.payouts[1].reference
 assert.throws(()=>merge(db,admin,{},next))
})
test('Handover requires paid sale, admin and completed delivery',()=>{
 const db=fixture(),args={id:'p',owner:'Owner'}
 for(const role of ['admin','manager','staff','client'])args[role]='https://example.invalid/'+role
 db.d.projects.push({id:'p',sale:'s',status:'Completed',events:[]})
 db.s.deals.push({id:'s'})
 assert.throws(()=>handover(db,admin,args))
 db.s.deals[0].paidAt=businessDate()
 assert.throws(()=>handover(db,dist,args))
 for(const link of ['https://','https://name:pass@example.com','http://example.com']){
   assert.throws(()=>handover(db,admin,{...args,client:link}),{status:422})
 }
 handover(db,admin,args)
 assert.equal(db.d.projects[0].handover.links.length,4)
 assert.throws(()=>handover(db,admin,args))
 assert.equal(plusWorkdays('2026-12-18'),'2026-12-23')
})
test('Strict capture check and disabled checkout',async()=>{
 const p={order_id:'order_1',id:'pay_valid',amount,currency:'INR',status:'captured',captured:true,amount_refunded:0}
 assert.equal(amount,6000000)
 assert.ok(captured(p,p.order_id))
 for(const changes of [{amount:1},{order_id:'different'},{status:'authorized'},{currency:'USD'},{amount_refunded:1},{captured:false}]){
  assert.ok(!captured({...p,...changes},p.order_id))
 }
 const previous=process.env.APPLEPAI_CHECKOUT_ENABLED
 try{delete process.env.APPLEPAI_CHECKOUT_ENABLED;await assert.rejects(checkout(null,{}),{status:503})}
 finally{if(previous)process.env.APPLEPAI_CHECKOUT_ENABLED=previous}
})
test('Credential storage binds each entry to the project',()=>{
 const key=randomBytes(32)
 const sealed=seal('example','p',key)
 assert.equal(reveal(sealed,'p',key),'example')
 assert.throws(()=>reveal(sealed,'other',key))
})
test('developer only receives Admin contact and proof of their own transfers',()=>{
 const db=fixture(),dev={...admin,id:'dev',role:'Developer',email:'dev@example.invalid'}
 db.a.users=[{...admin,phone:'9111111111'},dev]
 const job={id:'one',developer:dev.id,phone:'9222222222',owner:'Owner',distributor:'dist',partner:'rep',handover:{owner:'Owner'},status:'Completed',credentials:[]}
 db.d.projects=[job,{...job,id:'two',developer:'other'}]
 db.a.payouts=[{item:'one',mediaId:'mine'},{item:'two',mediaId:'other'},{item:'one',payee:'other',mediaId:'another'}]
 const view=scope(db,dev,{})
 assert.equal(view.adminPhone,'9111111111')
 assert.deepEqual(view.finance.transfers.map(t=>t.mediaId),['mine'])
 assert.equal(view.projects.length,1)
 for(const key of ['phone','owner','distributor','partner','handover'])assert.equal(key in view.projects[0],false)
})

test('PostgreSQL checkout, gateway reconciliation, replay and submitted-project credentials',async t=>{
 const pg=new PGlite()
 const sql=(parts,...values)=>{
   const args=[]
   const query=parts.reduce((acc,part,i)=>{
     const value=values[i-1]
     if(value?.fragment)return acc+value.fragment.replace('$1','$'+args.push(value.value))+part
     return acc+'$'+args.push(value)+part
   })
   if(query==='link=$1'||query==='order_id=$1')return {fragment:query,value:values[0]}
   return pg.query(query,args).then(r=>r.rows)
 }
 sql.json=JSON.stringify
 const settings={APPLEPAI_PAYMENT_MODE:'test',VERCEL_ENV:'preview',VERCEL_PROJECT_ID:'prj_test_fixture',APPLEPAI_TEST_PROJECT:'abcdefghijklmnopqrst',VITE_SUPABASE_URL:'https://abcdefghijklmnopqrst.supabase.co',DATABASE_URL:'postgres://postgres.abcdefghijklmnopqrst@example.pooler.supabase.com/postgres',RAZORPAY_KEY_ID:'rzp_test_fixture',RAZORPAY_KEY_SECRET:'fixture',RAZORPAY_WEBHOOK_SECRET:'fixture',APPLEPAI_CHECKOUT_ENABLED:'true',APPLEPAI_VAULT_KEY:randomBytes(32).toString('base64')}
 const old={...process.env}
 let payment=null,calls=0
 t.mock.method(globalThis,'fetch',async(url,options)=>{
   if(options.method==='POST'){calls++;return Response.json({id:'order_1',amount,currency:'INR'})}
   return Response.json(url.endsWith('/payments')?{items:payment?[payment]:[]}:payment)
 })
 try{
   Object.assign(process.env,settings)
   await pg.exec('create role anon;create role authenticated;create schema auth;create table auth.users(id uuid primary key)')
   for(const name of ['202612180001_operations','202612240001_sales'])
     await pg.exec(readFileSync('supabase/migrations/'+name+'.sql','utf8'))
   const sale={id:'sale',lead:'salon',status:'Approved'}
   for(const [kind,r] of [['deals',sale],['invoices',{id:'sale',amount:60000}],['leads',{id:'salon',name:'Salon'}],['projects',{id:'work',developer:'dev'}]])
     await sql`insert into applepai_ops.records(kind,id,position,body) values(${kind},${r.id},0,${sql.json(r)})`
   delete process.env.APPLEPAI_CHECKOUT_ENABLED
   const {link}=await shareLink(sql,{s:{deals:[sale]}},admin,'sale')
   const manual=await checkout(sql,{link,op:'status'})
   assert.equal(manual.status,'manual')
   assert.equal(manual.balance,60000)
   await assert.rejects(checkout(sql,{link,op:'order'}),{status:503})
   await assert.rejects(shareLink(sql,{deals:[]},partner,'sale'),{status:403})
   assert.equal(calls,0)
   Object.assign(process.env,settings)
   assert.equal((await checkout(sql,{link,op:'status'})).status,'ready')
   for(let i=0;i<2;i++)assert.equal((await checkout(sql,{link,op:'order'})).order,'order_1')
   assert.equal(calls,1)
   payment={order_id:'order_1',id:'pay_valid',amount,currency:'INR',status:'authorized',captured:false}
   assert.equal((await checkout(sql,{link,op:'order'})).status,'pending')
   await assert.rejects(checkout(sql,{link,op:'verify',payment:payment.id,signature:'not-valid'}),{status:403})
   payment.status='failed'
   assert.equal((await checkout(sql,{link,op:'status'})).status,'failed')
   assert.equal((await checkout(sql,{link,op:'order'})).order,'order_1')
   assert.equal(calls,1)
   payment.status='captured';payment.captured=true
   assert.equal((await checkout(sql,{op:'hook',order:'order_1',payment:payment.id})).status,'paid')
   assert.equal((await checkout(sql,{link,op:'order'})).status,'paid')
   assert.equal((await sql`select * from applepai_ops.records where kind='receipts'`).length,1)
   assert.equal((await checkout(sql,{link,op:'status'})).test,true)
   const split={id:'split',sale:'sale',eligible:3000,amount:3000,partnerEligible:7000,partnerAmount:7000}
   await sql`insert into applepai_ops.records(kind,id,position,body) values('payments','split',0,${sql.json(split)})`
   const review={event:'refund.processed',id:'rfnd_1',payment:payment.id,order:'order_1'}
   await processEvent(sql,review)
   await processEvent(sql,review)
   assert.equal((await checkout(sql,{link,op:'order'})).status,'review')
   const [held]=await sql`select body from applepai_ops.records where kind='payments'`
   assert.equal(held.body.eligible+held.body.partnerEligible,0)
   const [invoice]=await sql`select body from applepai_ops.records where kind='invoices'`
   assert.equal(invoice.body.gatewayEvents.length,1)
   const dev={role:'Developer',id:'dev'},actor=crypto.randomUUID()
   const run=(me,action,version,value='placeholder')=>vault(sql,{...me,userId:actor},{id:'work',action,value,version},async()=>{})
   const stage=status=>sql`update applepai_ops.records set body=jsonb_set(body,'{status}',to_jsonb(${status}::text)) where kind='projects' and id='work'`
   await stage('In progress')
   await assert.rejects(run(dev,'write'),{status:403})
   await stage('Submitted')
   await run(dev,'write')
   const first=await run(dev,'read')
   assert.equal(first.value,'placeholder')
   await assert.rejects(run({...dev,id:'another'},'read'),{status:403})
   await assert.rejects(run(dev,'write'),{status:409})
   await run(dev,'write',first.version,'updated')
   await assert.rejects(run(dev,'write',first.version),{status:409})
   await run(dev,'request')
   assert.equal((await run(admin,'status')).requested,true)
   assert.equal((await run(admin,'read')).value,'updated')
   await assert.rejects(run(admin,'write',first.version),{status:409})
   for(const state of ['Completed','Cancelled','Revision requested']){
     await stage(state)
     for(const action of ['read','status','write'])await assert.rejects(run(dev,action),{status:403})
   }
   await assert.rejects(run(admin,'write'),{status:409})
   await run(admin,'write',(await run(admin,'read')).version)
   assert.equal((await run(admin,'status')).requested,false)
 }finally{
   for(const k of Object.keys(settings))if(old[k]===undefined)delete process.env[k];else process.env[k]=old[k]
   await pg.close()
 }
})

test('Assigned partner drives a sale from start to verified payment without changing the split',()=>{
 let db=command(fixture(),admin,{...salon,seller:dist.id})
 const id=db.s.leads[0].id
 const act=(user,action,data={})=>{db=command(db,user,{id,action,...data})}
 const stage=n=>{for(const user of [admin,dist,partner])
   assert.equal(pipeline(user===admin?db.s:scope(db,user,{}))[0].stage,n)}
 act(dist,'assign',{team:'team',seller:partner.id,date:businessDate()})
 stage(1)
 assert.throws(()=>act({...partner,id:'other'},'start'))
 assert.throws(()=>act(partner,'assign',{seller:'self'}))
 assert.throws(()=>act(dist,'start'))
 assert.throws(()=>act(partner,'quote',{scope:'Early'}))
 act(partner,'start')
 assert.equal(db.s.tasks[0].status,'In progress')
 assert.throws(()=>act(partner,'start'))
 for(const time of ['14:00','15:30'])act(partner,'meeting',{date:businessDate(),time})
 stage(2)
 assert.equal(db.s.meetings.length,1)
 act(partner,'stage',{status:'Visited',notes:'Met owner'})
 stage(3)
 assert.equal(db.s.tasks[0].status,'Completed')
 assert.equal(db.s.meetings[0].status,'Held')
 act(partner,'stage',{status:'Not interested'})
 stage(5)
 act(partner,'stage',{status:'Interested'})
 assert.equal(db.s.visits.length,1)
 act(partner,'quote',{scope:'CRM'})
 stage(4)
 assert.throws(()=>act(partner,'quote',{scope:'Duplicate'}))
 approveSale(db,db.s.deals[0])
 stage(6)
 const invoice=db.a.invoices[0]
 db.a.receipts.push({id:'payment',invoice:invoice.id,status:'Verified',amount:60000,reference:'test'})
 markPaid(db,invoice,businessDate())
 stage(7)
 assert.deepEqual(distributorAmounts(db.s.payments),[10000,7000,0,3000])
})
