import test from 'node:test'
import assert from 'node:assert/strict'
import {assemble,merge,scope} from '../server/domain.js'
import {projectAction,bugAction,handover} from '../server/projects.js'
import {approveSale,ledger,financial,recordTransfer} from '../src/features/admin/model.js'
import {markPaid,approveDelivery} from '../src/features/business.js'
import {invoiceReview} from '../src/features/admin/financeViews.js'
import {businessDate} from '../src/features/projectRules.js'
import {supportEnd} from '../src/features/admin/projectIndex.js'

const date=businessDate()
const member=(role,id)=>({role,id,email:id+'@example.invalid',name:id,status:'Active'})
const admin=member('Admin','admin'),dist=member('Distributor','dist'),dev=member('Developer','dev')
const rep={...member('Partner','rep'),team:'team'}
for(const seller of [admin,dist,rep])for(const builder of [admin,dev]){
 test(seller.role+' marketing and '+builder.role+' development · enquiry to verified support',()=>{
  let db=assemble([],{})
  db.a.users=[admin,dist,dev]
  db.s.teams=[{id:'team',distributor:'dist'}]
  db.s.partners=[rep]
  db.a.enquiries=[{id:'web',name:'Owner',phone:'9876543210',salon:'Sample',locality:'West',status:'New'}]
  function save(fn,actor=admin){
   const value=structuredClone(scope(db,actor,{}))
   fn(value)
   db=merge(db,actor,{},value)
  }
  const act=(who,action,args={})=>save(x=>projectAction(x,who,{action,id:x.s.leads[0]?.id||'web',...args},{}))
  act(admin,'convert',{seller:seller===admin?'self':'dist'})
  if(seller!==admin)act(dist,'assign',{seller:seller===dist?'self':'rep',team:'team',date})
  if(seller===rep)assert.throws(()=>act(dist,'start'))
  act(seller,'start')
  act(seller,'meeting',{date,time:'10:00'})
  act(seller,'stage',{status:'Visited',notes:'Demo'})
  act(seller,'stage',{status:'Negotiation'})
  act(seller,'stage',{status:'Interested'})
  act(seller,'quote',{scope:'Salon CRM'})
  assert.throws(()=>act(seller,'quote',{scope:'Duplicate'}))
  save(x=>approveSale(x,x.s.deals[0]))
  const sale=db.s.deals[0].id
  const receipt=(amount,id)=>save(x=>x.a.receipts.unshift({amount,id,date,invoice:sale,reference:id,status:'Pending',reason:'Review'}))
  const verify=()=>save(x=>x.a.receipts[0].status='Verified')
  const confirm=()=>save(x=>markPaid(x,x.a.invoices[0],date))
  receipt(20000,'part');verify()
  assert.throws(confirm)
  receipt(40000,'balance');verify()
  assert.equal(financial(db).pending,0)
  confirm()
  assert.equal(ledger(db).find(l=>l.role==='Distributor')?.available||0,seller===admin?0:seller===rep?3000:10000)
  assert.equal(ledger(db).find(l=>l.role==='Partner')?.available||0,seller===rep?7000:0)
  const job={sale,id:'work',name:'Sample',developer:builder.id,fee:builder===dev?10000:0,selfDevelopment:builder===admin,
    status:'New assignment',payment:'Estimated',steps:[{title:'Setup'}],events:[],blockers:[],deliveries:[],transactions:[],credentials:[]}
  assert.throws(()=>save(x=>x.d.projects.push({...job,developer:'rep'})))
  save(x=>x.d.projects.push(structuredClone(job)))
  assert.equal(scope(db,dev,{}).projects.length,Number(builder===dev))
  const work=fn=>save(x=>fn((x.d||x).projects[0]),builder)
  work(p=>p.status='In progress')
  const submit=()=>work(p=>{p.steps[0].done=true;p.deliveries.unshift({date,notes:'Delivered'});p.status='Submitted'})
  submit()
  save(x=>Object.assign(x.d.projects[0],{status:'Revision requested',feedback:'Revise'}))
  submit()
  assert.equal(db.d.projects[0].deliveries.length,2)
  const deliver=()=>save(x=>handover(x,admin,{id:'work',owner:'Owner',...Object.fromEntries(['admin','staff','manager','client'].map(k=>[k,'https://example.invalid/'+k]))}))
  assert.throws(deliver)
  save(x=>approveDelivery(x.d.projects[0],date))
  deliver()
  assert.throws(deliver)
  assert.ok(supportEnd(date)>date)
  const bug=(who,action,args)=>bugAction(db,who,{id:'work',action,...args})
  bug(admin,'report',{developer:builder.id,title:'Display',description:'Misaligned text'})
  const bugId=db.d.projects[0].bugs[0].id
  bug(builder,'fix',{bugId,resolution:'Aligned'})
  bug(admin,'verify',{bugId,fixedAt:db.d.projects[0].bugs[0].fixedAt})
  assert.ok(db.d.projects[0].bugs[0].closedAt)
  for(const line of ledger(db))save(x=>recordTransfer(x,line,line.available,'transfer-'+line.role,{method:'UPI',date}))
  const marketing=seller===admin?0:10000
  assert.equal(financial(db).cash,60000-marketing-job.fee)
  receipt(-500,'reversal');verify()
  assert.equal(invoiceReview(db.a,sale).net,59500)
  assert.equal(financial(db).recovery,marketing)
  assert.equal(db.d.projects[0].payment,builder===dev?'Received':'Eligible')
  for(const line of ledger(db).filter(l=>l.role!=='Developer'))
    save(x=>recordTransfer(x,line,-line.received,'return-'+line.role,{date,reason:'Returned',method:'UPI'}))
  assert.equal(financial(db).recovery,0)
  receipt(500,'restored');verify()
  assert.equal(financial(db).pending,0)
  confirm()
  assert.equal(financial(db).pending,marketing)
 })
}
