import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {checkoutFixture} from './checkoutFixture.js'
import {quote,defaults} from '../src/features/ownerPricing.js'
import {allocation} from '../src/features/projectRules.js'
import {bank,referrals,createReferral,referralAttempt} from '../server/referrals.js'
import {workspace} from '../api/owner.js'
import {sellerPortal} from '../server/ownerPortal.js'
import {assemble,merge} from '../server/domain.js'
import {reconcile} from '../src/features/business.js'
import {recordTransfer,ledger} from '../src/features/admin/model.js'

test('Branch-specific base and split exclude all add-ons',()=>{
 for(const [branches,base,amount,partnerAmount] of [['Single branch',38000,2000,4000],['2–5 branches',60000,3000,7000],['6–10 branches',70000,3000,7000]]){
  const q=quote({branches,years:2,designCode:'NO4006'},defaults)
  assert.equal(q.total,base+1200+4000+(base===70000?20000:0))
  const split=marketing=>allocation({marketing,basePrice:base})
  assert.deepEqual(split('admin'),{amount:0,partnerAmount:0})
  assert.deepEqual(split('partner'),{amount,partnerAmount})
  assert.deepEqual(split('distributor'),{amount:amount+partnerAmount,partnerAmount:0})
  assert.deepEqual(allocation({referrer:'parent',basePrice:base}),{amount:0,partnerAmount})
 }
})

test('Owner referrals bind to seller, stay private and settle only after verified delivery',async()=>{
 const {pg,sql}=await checkoutFixture()
 try{
 for(const m of ['202612290001_salon_owners','202612300001_owner_workflow','202612300003_owner_test_checkout','202612310001_owner_delivery','202701010001_referrals'])
  await pg.exec(readFileSync('supabase/migrations/'+m+'.sql','utf8'))
 await pg.exec(`insert into auth.users values(gen_random_uuid()),(gen_random_uuid());
 insert into applepai_ops.records(kind,id,body,position) values
 ('users','admin','{"id":"admin","role":"Admin","status":"Active","email":"admin@example.org"}',0),
 ('partners','partner','{"id":"partner","email":"partner@example.org"}',0),
 ('leads','l','{"id":"l","phone":"8888888888"}',0),
 ('deals','s','{"id":"s","lead":"l","status":"Approved","marketing":"partner","partner":"partner","price":60000}',0),
 ('invoices','s','{"id":"s","amount":60000}',0),
 ('payments','p','{"id":"p","sale":"s","partner":"partner","lead":"l","amount":3000,"partnerAmount":7000,"paid":0,"partnerPaid":0,"direct":true}',0);
 insert into applepai_ops.salon_owners(sale,seller,owner_id,registered_at,email) select 's','partner',id,now(),'parent@example.org' from auth.users limit 1`)
 const [{referral_code:invite}]=await sql`select referral_code from applepai_ops.salon_owners`
 const b={invite,op:'send'}
 await assert.rejects(referralAttempt(sql,b,'parent@example.org','bad'))
 const attempt=await referralAttempt(sql,b,'child@example.org','child')
 const profile={phone:'7777777777',owner:'New owner',salon:'Sample',address:'Mumbai'}
 await createReferral(sql,attempt,profile)
 const plan=quote({years:1,branches:'Single branch'},defaults)
 await sql`update applepai_ops.salon_owners set email='child@example.org',profile=${sql.json(profile)},registered_at=now(),owner_id=(select id from auth.users where id not in(select owner_id from applepai_ops.salon_owners where owner_id is not null)) where sale='child'`
 const actor={role:'Admin',id:'admin'}
 const [owner]=await sql`select owner_id id,email from applepai_ops.salon_owners where sale='child'`
 const submit=()=>workspace(sql,{op:'plan',...plan},owner)
 await submit()
 const initial=await sql`select * from applepai_ops.records`
 const requestKey=initial.find(r=>r.kind==='deals'&&r.id==='child').body.requestKey
 const review={id:'child',action:'reject',plan,requestKey}
 await sellerPortal(sql,actor,review,structuredClone(assemble(initial,{})),initial,async()=>{})
 assert.equal((await sql`select plan from applepai_ops.salon_owners where sale='child'`)[0].plan,null)
 await submit()
 const rows=await sql`select * from applepai_ops.records`
 const db=structuredClone(assemble(rows,{}))
 await assert.rejects(sellerPortal(sql,actor,review,db,rows,async()=>{}))
 await sellerPortal(sql,actor,{id:'child',action:'approve',plan,requestKey:db.s.deals.find(s=>s.id==='child').requestKey},db,rows,async()=>{})
 const index=await sellerPortal(sql,actor,{id:'directory',action:'salesIndex'},db,rows,async()=>{})
 assert.ok(index.items.some(x=>x.id==='child'&&x.registered))
 assert.equal((await referrals(sql,'s',true))[0].amount,4000)
 assert.equal((await referrals(sql,'partner'))[0].amount,2000)
 assert.equal((await referrals(sql,'other')).length,0)
 const sale=db.s.deals.find(x=>x.id==='child')
 assert.equal(sale.price,38000)
 db.a.invoices.find(x=>x.id==='child').paidAt='2027-01-01'
 db.a.receipts.push({id:'r',invoice:'child',status:'Verified',amount:38800,reference:'verified'})
 reconcile(db)
 const childLines=db=>ledger(db).filter(l=>l.name.startsWith('Sample'))
 assert(childLines(db).every(l=>l.available===0))
 sale.handoverVerified=true
 reconcile(db)
 const next=structuredClone(db)
 for(const line of childLines(db))recordTransfer(next,line,line.available,'TXN'+line.role,{method:'UPI'})
 const saved=merge(db,actor,{},next)
 assert.deepEqual(saved.a.payouts.map(x=>x.payee).sort(),['owner:s','partner'])
 assert.equal(childLines(saved).reduce((a,x)=>a+x.available,0),0)
 await bank(sql,'partner',{name:'Partner',phone:'7777777777',upi:'test@upi'})
 assert.equal((await bank(sql,'partner')).upi,'test@upi')
 }finally{await pg.close()}
})
