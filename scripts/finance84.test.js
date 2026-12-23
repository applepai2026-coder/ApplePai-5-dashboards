import test from 'node:test'
import assert from 'node:assert/strict'
import {assemble,scope,merge} from '../server/domain.js'
import {claimExpense} from '../server/finance.js'
import {financial,ledger,recordTransfer,approveSale,projectAccounts} from '../src/features/admin/model.js'
import {markPaid,approveDelivery} from '../src/features/business.js'
import {businessDate} from '../src/features/projectRules.js'
import {csvText,expenseSummary,validMoney} from '../src/features/financeRules.js'
import {writeKey} from '../server/receipts.js'
import {readFileSync} from 'node:fs'
import {PGlite} from '@electric-sql/pglite'
import {readRecords,sync} from '../server/records.js'
import {applyChanges} from '../server/changes.js'
import {changesFor} from '../src/features/businessChanges.js'
const today=businessDate()
const account=(role,id)=>({role,id,email:id+'@example.invalid',name:id,status:'Active'})
const a=account('Admin','admin'),d=account('Distributor','dist'),p={...account('Partner','rep'),team:'t'},v=account('Developer','dev')
function setup(){
 const db=assemble([],{})
 db.a.users=[a,d,v]
 db.s.partners=[p]
 db.s.teams=[{id:'t',distributor:d.id}]
 db.s.leads=[{id:'salon',name:'QA Salon',team:'t'}]
 db.s.deals=[{id:'sale',lead:'salon',partner:'rep',team:'t',price:60000,status:'Pending'}]
 approveSale(db,db.s.deals[0])
 db.a.receipts=[{id:'r',invoice:'sale',amount:60000,date:today,status:'Verified',reference:'REF-001'}]
 markPaid(db,db.a.invoices[0],today)
 const job={id:'project',name:'QA CRM',sale:'sale',developer:v.id,fee:10000,status:'Submitted',transactions:[],credentials:[],events:[]}
 approveDelivery(job,today)
 db.d.projects=[job]
 return db
}
const post=(db,fn)=>{
 const next=structuredClone(db)
 fn(next)
 return merge(db,a,{},next)
}
const line=(db,role)=>ledger(db).find(r=>r.role===role)
function pay(db,role,amount,reference,opts={}){
 return post(db,row=>recordTransfer(row,line(row,role),amount,reference,{method:'UPI',date:today,...opts}))
}
test('Each role gets its own partial payment history, notification and balance',()=>{
 let db=setup()
 for(const role of [p,d,v]){
   db=pay(db,role.role,100.35,role.id+'-1')
   db=pay(db,role.role,200.45,role.id+'-2')
   const view=scope(db,role,{})
   assert.equal(view.finance.transfers.length,2)
   assert.equal((view.alerts||view.notices).filter(r=>r.text.includes('Payment recorded')).length,2)
   assert.equal(line(db,role.role).received,300.8)
   db=pay(db,role.role,line(db,role.role).available,role.id+'-3')
   assert.equal(line(db,role.role).available,0)
   assert.throws(()=>pay(db,role.role,0.01,role.id+'-4'))
 }
 assert.equal(financial(db).cash,40000)
 assert.equal(financial(db).profit,40000)
 assert.equal(financial(db).pending,0)
 db=pay(db,'Developer',-300,'recovery',{reason:'Returned payment'})
 assert.equal(financial(db).profit,40000)
 assert.equal(financial(db).cash,40300)
 assert.equal(financial(db).pending,300)
})
test('Duplicate references, overpayment, edited history and unsupported precision are rejected',()=>{
 const db=pay(setup(),'Partner',300,'payment-1')
 assert.throws(()=>pay(db,'Developer',5,'PAYMENT-1 '))
 assert.throws(()=>pay(db,'Partner',-100,'refund'))
 assert.throws(()=>pay(db,'Distributor',3000.01,'overpaid'))
 assert.throws(()=>post(db,x=>{x.a.payouts[0].amount=400}))
 assert.throws(()=>post(db,x=>x.a.receipts.push({id:'copy',invoice:'sale',amount:-10,status:'Pending',reference:'ref-001'})))
 assert(!validMoney(0.001))
 assert(!validMoney(Infinity))
 assert(csvText([['=1+1','@formula',-200]]).includes(`"'=1+1","'@formula","-200"`))
})
test('Requests reserve funds until rejected or matched to the approved transfer',()=>{
 let db=post(setup(),x=>x.a.requests.push({id:'reserve',amount:2400,item:line(x,'Distributor').id,status:'Pending'}))
 assert.equal(line(db,'Distributor').available,600)
 assert.throws(()=>pay(db,'Distributor',601,'excess'))
 assert.throws(()=>post(db,x=>x.a.requests[0].status='Approved'))
 db=post(db,x=>{
   recordTransfer(x,line(x,'Distributor'),2400,'paid-req',{request:'reserve',method:'Bank transfer'})
   x.a.requests[0].status='Approved'
 })
 assert.equal(line(db,'Distributor').received,2400)
})
const cost={vendor:'Travel supplier',category:'Travel',date:today,amount:125.50,project:'salon'}
test('Claims are restricted to assigned work. Approval affects profit, reimbursement affects cash once',()=>{
 let db=setup()
 assert.throws(()=>claimExpense(db,scope(db,v,{}),v,cost))
 assert.throws(()=>claimExpense(db,scope(db,p,{}),p,{...cost,project:'other'}))
 for(const u of [d,p,v]){
   const view=scope(db,u,{})
   claimExpense(db,view,u,{...cost,project:u===v?'project':'salon'})
   assert.equal(scope(db,u,{}).finance.expenses.length,1)
 }
 assert.equal(expenseSummary(db.a.expenses).submitted,376.5)
 assert.equal(financial(db).profit,40000)
 db=post(db,x=>x.a.expenses[0].status='Approved')
 assert.equal(financial(db).profit,39874.50)
 assert.equal(financial(db).cash,60000)
 assert.equal(financial(db).dueExpenses,125.50)
 assert.equal(projectAccounts(db)[0].profit,39874.50)
 const reimburse=x=>x.a.expenses[0].reimbursement={method:'UPI',reference:'travel-1',date:today}
 db=post(db,reimburse)
 assert.equal(financial(db).cash,59874.50)
 assert.equal(financial(db).dueExpenses,0)
 assert.equal(financial(db).profit,39874.50)
 assert.throws(()=>post(db,x=>x.a.expenses[0].reimbursement.reference='second'))
 assert.throws(()=>post(db,x=>x.a.expenses.pop()))
 assert.throws(()=>post(db,x=>x.a.expenses[1].status='Rejected'))
 db=post(db,x=>Object.assign(x.a.expenses[1],{status:'Rejected',reason:'Missing proof'}))
 assert.equal(scope(db,p,{}).finance.expenses[0].reason,'Missing proof')
 assert.equal(scope(db,d,{}).finance.expenses[0].status,'Pending')
 assert(writeKey(p.id,{op:'expense',requestId:crypto.randomUUID()}))
})
test('Overheads are separate from per-salon costs and never change commission allocations',()=>{
 let db=post(setup(),x=>x.a.expenses.push({...cost,project:'overhead',id:'office',status:'Pending'}))
 db=post(db,x=>x.a.expenses[0].status='Approved')
 assert.equal(financial(db).overhead,125.5)
 assert.equal(financial(db).profit,39874.5)
 assert.equal(projectAccounts(db)[0].profit,40000)
 assert.equal(financial(db).pending,20000)
})
test('Payment reservations cover pending receipts and refunds',()=>{
 const db=setup()
 const receipt={invoice:'sale',status:'Pending',date:today,amount:-40000,reference:'refund',id:'one'}
 const pending=post(db,x=>x.a.receipts.push(receipt))
 assert.throws(()=>post(pending,x=>x.a.receipts.push({...receipt,id:'two',reference:'other'})))
 assert.throws(()=>post(db,x=>x.a.receipts.push({...receipt,amount:50})))
})
test('PostgreSQL role reads preserve payment references and proofs only for their owners',async()=>{
 const pg=new PGlite()
 const sql=async(parts,...values)=>(await pg.query(parts.reduce((a,b,i)=>a+'$'+i+b),values)).rows
 try{
  await pg.exec('create role anon;create role authenticated;create schema auth;create table auth.users(id uuid primary key)')
  await pg.exec(readFileSync('supabase/migrations/202612180001_operations.sql','utf8'))
  let db=setup()
  claimExpense(db,scope(db,p,{}),p,{...cost,mediaId:'private-proof',proof:'ride.png'})
  const before=structuredClone(db)
  const next=pay(db,'Partner',400,'one')
  const other=pay(db,'Partner',200,'two')
  const delta=changesFor('Admin',before,next)
  assert.throws(()=>applyChanges('Admin',other,delta))
  db=pay(next,'Distributor',1100,'three')
  db=pay(db,'Developer',5600,'four')
  for(const row of db.a.payouts)row.mediaId='proof-'+row.reference
  await sync(sql,db,[])
  for(const user of [d,p,v]){
    const rows=await readRecords(sql,user)
    const view=scope(assemble(rows,{}),user,{})
    assert.equal(view.finance.transfers.length,1)
    assert.equal(view.finance.transfers[0].mediaId,'proof-'+(user===p?'one':user===d?'three':'four'))
    assert.equal(view.finance.transfers[0].reference,user===p?'one':user===d?'three':'four')
    assert.equal(view.finance.expenses.length,user===p?1:0)
    if(user===p)assert(!view.payments[0].reference)
    if(user===d)assert(!view.payments[0].partnerReference)
    assert.throws(()=>applyChanges(user.role,view,[{section:'self',key:'expenses',before:null,after:{id:'forged'}}]))
  }
 }finally{await pg.close()}
})
