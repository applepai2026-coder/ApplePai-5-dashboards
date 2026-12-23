import {quote,defaults,canRelease} from '../src/features/ownerPricing.js'
import {notifyOwner} from '../server/ownerUpdates.js'
test('Owner pricing and payout gates',()=>{
 for(const [i,branches] of ranges.entries())for(const years of [1,2,3]){
  assert.equal(quote({branches,years},defaults)?.total,i===3?undefined:[38000,60000,70000][i]+defaults.domain[years-1]+(i===2?20000:0))
 }
 const sale={ownerRequired:true,paidAt:'2026-12-21'}
 assert(!canRelease(sale))
 sale.handoverVerified=true
 assert(canRelease(sale))
 assert(!canRelease({...sale,paymentHold:true}))
})
import {designs,defaultCode} from '../src/features/siteDesigns.js'
test('Public site choices have stable IDs, server prices and legacy compatibility',()=>{
 const p={years:2,branches:ranges[2]}
 assert.equal(new Set(designs.map(d=>d.code)).size,6)
 assert.equal(quote(p,defaults).designCode,defaultCode)
 assert.equal(quote(p,defaults).total,91200)
 for(const [i,d] of designs.entries()){
  assert.match(d.code,/^(?=.*[A-Z])(?=.*[0-9])[A-Z0-9]{6}$/)
  assert(i?d.fee>=1000&&d.fee<=4000:d.fee===0)
  const q=quote({...p,designCode:d.code,designFee:-1000,total:1},defaults)
  assert.equal(q.total,91200+d.fee)
  assert.equal(q.designFee,d.fee)
 }
 for(const designCode of ['BAD123',null,{},''])assert.equal(quote({...p,designCode},defaults),null)
})
import test from 'node:test'
import assert from 'node:assert/strict'
import {allowedStep,validPassword,validPlan,ranges,supportUntil} from '../src/features/ownerRules.js'
import {reconcile} from '../src/features/business.js'
import {sellerPortal} from '../server/ownerPortal.js'
import {assemble} from '../server/domain.js'
import {readFileSync} from 'node:fs'
import {checkoutFixture} from './checkoutFixture.js'
test('Owner registration and plans enforce the agreed combinations',()=>{
 for(const branches of ranges)for(const years of [1,2,3])assert(validPlan({years,branches}))
 assert(!validPlan({branches:'16+',years:2}))
 assert(!validPassword('abcdefgh1'))
 assert(!validPassword('12345678!'))
 assert(validPassword('Tea1234!'))
 assert.equal(supportUntil('2028-01-31'),'2028-02-29')
})
test('Setup, owner confirmation, and call are independent and ordered',()=>{
 const sale={status:'Approved',paidAt:'2027-01-03'},r={owner_id:'owner',seller:'rep',approved_at:1}
 const rep={role:'Partner',id:'rep'},owner={role:'Owner',id:'owner'},admin={role:'Admin',id:'admin'}
 assert(!allowedStep(r,'setup',admin,sale,true))
 assert(!allowedStep(r,'setup',rep,sale,false))
 assert(allowedStep(r,'setup',rep,sale,true))
 assert(!allowedStep(r,'confirm',owner,sale,true))
 r.setup_at=1
 assert(!allowedStep(r,'confirm',rep,sale,true))
 assert(allowedStep(r,'confirm',owner,sale,true))
 assert(!allowedStep(r,'verify',admin,sale,true))
 r.confirmed_at=1
 assert(allowedStep(r,'verify',admin,sale,true))
 assert(!allowedStep(r,'verify',admin,{...sale,paymentHold:true},true))
})
test('Marketing shares require full payment and verified handover, and relock on reversal',()=>{
 for(const [amount,partnerAmount] of [[3000,7000],[10000,0],[0,0]]){
 const db=assemble([],{}),sale={id:'s',status:'Approved',ownerRequired:true},p={sale:'s',amount,partnerAmount}
 db.s.deals.push(sale);db.s.payments.push(p)
 db.a.invoices.push({id:'s',amount:60000,paidAt:'2027-01-01'})
 db.a.receipts.push({invoice:'s',status:'Verified',amount:60000})
 reconcile(db);assert.equal(p.eligible+p.partnerEligible,0)
 sale.handoverVerified=true;reconcile(db)
 assert.equal(p.eligible,amount);assert.equal(p.partnerEligible,partnerAmount)
 db.a.receipts.push({invoice:'s',status:'Verified',amount:-1})
 reconcile(db);assert.equal(p.eligible+p.partnerEligible,0)
 }
})
test('Migration protects pending sales and only their assigned seller can share',async()=>{
 const {sql,pg}=await checkoutFixture()
 try{
 const body={id:'s',status:'Approved',partner:'rep'}
 await sql`insert into applepai_ops.records(kind,id,body,position) values('deals','s',${sql.json(body)},0)`
 const migration=readFileSync('supabase/migrations/202612290001_salon_owners.sql','utf8')
 await pg.exec(migration);await pg.exec(migration)
 const workflow=readFileSync('supabase/migrations/202612300001_owner_workflow.sql','utf8')
 await pg.exec(workflow);await pg.exec(workflow)
 const activation=readFileSync('supabase/activate-owner-invitations.sql','utf8')
 await pg.exec(activation);await pg.exec(activation)
 const db=assemble(await sql`select * from applepai_ops.records`,{})
 assert(db.s.deals[0].ownerRequired)
 for(const m of ['202612300003_owner_test_checkout','202612310001_owner_delivery','202701010001_referrals'])
  await pg.exec(readFileSync('supabase/migrations/'+m+'.sql','utf8'))
 const directory=role=>sellerPortal(sql,{role},{action:'directory'},db)
 await assert.rejects(directory('Developer'))
 const {rates}=await directory('Admin')
 assert.deepEqual(rates,defaults)
 await notifyOwner(sql,'s','Hello')
 const [row]=await sql`select notifications from applepai_ops.salon_owners where sale='s'`
 assert.equal(row.notifications[0].text,'Hello')
 const invite=id=>sellerPortal(sql,{id,role:'Partner'},{id:'s',action:'invite'},db)
 await assert.rejects(invite('other'))
 const first=await invite('rep')
 assert.equal((await invite('rep')).link,first.link)
 await sql`update applepai_ops.salon_owners set expires_at=now()-interval '1 day'`
 assert.notEqual((await invite('rep')).link,first.link)
 const support=readFileSync('supabase/migrations/202612300002_handover_support.sql','utf8')
 await pg.exec(`insert into applepai_ops.records(kind,id,body,position)
   values ('projects','p','{"id":"p","sale":"s","handover":{"date":"2026-01-10"}}',0);
   update applepai_ops.salon_owners set setup_at='2026-01-30',confirmed_at='2026-01-30T20:00:00Z' where sale='s'`)
 await pg.exec(support)
 await pg.exec(support)
 const [job]=await sql`select body from applepai_ops.records where kind='projects' and id='p'`
 assert.deepEqual(job.body.handover,{date:'2026-01-10',confirmedDate:'2026-01-31'})
 await pg.exec(`update applepai_ops.records set body=body||'{"status":"Rejected"}' where kind='deals' and id='s'`)
 assert.equal((await directory('Admin')).owners.length,0)
 }finally{await pg.close()}
})
