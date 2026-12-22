import {test} from 'node:test'
import assert from 'node:assert/strict'
import {assemble,scope,merge} from '../server/domain.js'
import {applyChanges} from '../server/changes.js'
import {changesFor} from '../src/features/businessChanges.js'
import {watchBusiness} from '../src/features/liveBusiness.js'
import {readRecords} from '../server/records.js'
import {checkoutFixture} from './checkoutFixture.js'

test('Distributor reads only associated partner payout proofs after a direct sale',async()=>{
  const {pg,sql}=await checkoutFixture()
  try{
    for(const [kind,id,body] of [
      ['teams','team',{distributor:'dist'}],
      ['payments','fund',{team:'team',direct:true}],
      ['payouts','proof',{item:'fundPartner',payee:'rep'}],
      ['payouts','private',{item:'otherPartner',payee:'other'}],
    ])await sql`insert into applepai_ops.records(kind,id,body,position) values(${kind},${id},${sql.json({...body,id})},0)`
    // Model postgres.js JSON encoding when Postgres infers a JSONB parameter.
    const query=(parts,...values)=>sql(parts,...values.map((v,i)=>
      parts[i+1].startsWith('::jsonb')?JSON.stringify(v):v))
    const rows=await readRecords(query,{id:'dist',role:'Distributor'})
    assert.deepEqual(rows.filter(r=>r.kind==='payouts').map(r=>r.id),['proof'])
  }finally{await pg.close()}
})

const actor=(role,id)=>({role,id,email:id+'@example.org',status:'Active'})
const owner=actor('Admin','admin'),dist=actor('Distributor','dist'),dev=actor('Developer','dev1')
const partner={...actor('Partner','rep'),team:'team'}
function fixture(){
  const db=assemble([],{})
  db.a.users=[owner,dist,dev]
  db.s.teams=[{id:'team',distributor:'dist'}]
  db.s.partners=[partner]
  db.s.leads=[{id:'salon',team:'team'},{id:'other',team:'team'}]
  db.s.tasks=[{id:'visit',lead:'salon',team:'team',partner:'rep',status:'In progress'}]
  const sale={team:'team',lead:'salon',partner:'rep'}
  db.s.deals=[{...sale,id:'sale',price:60000,status:'Approved'}]
  db.a.invoices=[{id:'sale',amount:60000}]
  db.s.payments=[{...sale,id:'fund',sale:'sale',amount:3000,partnerAmount:7000,paid:0,partnerFunded:0,partnerPaid:0}]
  db.d.projects=[{id:'project',sale:'sale',developer:'dev1',status:'New assignment',steps:[],credentials:[],blockers:[],deliveries:[],fee:10000}]
  return db
}
function edit(db,user,fn){
  const base=JSON.parse(JSON.stringify(scope(db,user,{})))
  const draft=structuredClone(base)
  fn(draft)
  return JSON.parse(JSON.stringify(changesFor(user.role,base,draft)))
}
function commit(db,user,delta){
  const view=scope(db,user,{})
  return merge(db,user,{},applyChanges(user.role,view,delta))
}
test('stale admin edits preserve public enquiries and simultaneous developer progress',()=>{
  let db=fixture()
  db.s.deals[0].paidAt=db.a.invoices[0].paidAt='2026-12-18'
  db.a.receipts.push({id:'paid',invoice:'sale',amount:60000,status:'Verified',reference:'TEST'})
  const a=edit(db,owner,x=>{x.s.leads[1].name='Updated'})
  const d=edit(db,dev,x=>{x.projects[0].status='In progress'})
  db.a.enquiries.push({id:'new'})
  db=commit(db,dev,d)
  db=commit(db,owner,a)
  assert.equal(db.a.enquiries[0].id,'new')
  assert.equal(db.d.projects[0].status,'In progress')
  assert.equal(db.s.leads[1].name,'Updated')
})
test('partner visit and independent distributor lead edit converge across roles',()=>{
  let db=fixture()
  const a=edit(db,dist,x=>{x.leads[1].name='Updated'})
  const b=edit(db,partner,x=>{
    const details={partner:'rep',lead:'salon',team:'team'}
    x.tasks[0].status='Completed'
    x.visits.push({...details,id:'report',task:'visit'})
    x.meetings.push({...details,id:'follow',status:'Proposed'})
    x.alerts.unshift({text:'Visit completed'})
  })
  db=commit(db,partner,b)
  db=commit(db,dist,a)
  const current=scope(db,dist,{})
  assert.equal(current.tasks[0].status,'Completed')
  assert.equal(current.meetings[0].status,'Proposed')
  assert.equal(current.visits.length,1)
  assert.equal(current.alerts.length,1)
  assert.ok(current.leads.find(l=>l.name==='Updated'))
})
test('stale changes and deletions conflict atomically with newer records',()=>{
  const db=fixture()
  const patch=edit(db,owner,x=>{x.s.leads[0].name='Draft';x.s.leads.pop()})
  db.s.leads[1].name='New'
  assert.throws(()=>commit(db,owner,patch),{status:409})
  assert.equal(db.s.leads[0].name,undefined)
  assert.equal(db.s.leads[1].name,'New')
})
test('parallel inserts preserved and same ID cannot be inserted twice',()=>{
  let db=fixture()
  const add=id=>edit(db,owner,x=>x.a.enquiries.unshift({id}))
  const a=add('one'),b=add('two')
  db=commit(commit(db,owner,a),owner,b)
  assert.deepEqual(db.a.enquiries.map(x=>x.id),['two','one'])
  assert.throws(()=>commit(db,owner,a),{status:409})
})
test('change sets remain subject to current scope and developer fee rules',()=>{
  const db=fixture()
  const d=edit(db,dev,x=>{x.projects[0].fee=0})
  assert.throws(()=>commit(db,dev,d))
  db.d.projects[0].developer='other'
  assert.throws(()=>commit(db,dev,d),{status:409})
  assert.throws(()=>commit(db,dev,[{section:'a',key:'invoices',before:null,after:{id:'1'}}]))
})
test('signals coalesce, reconnect refreshes and unmount removes listeners',async()=>{
  const env=Object.assign(new EventTarget(),{document:new EventTarget(),navigator:{},setTimeout,clearTimeout,setInterval,clearInterval})
  let signal,status,removed=false,reads=0
  const channel={on(_,filter,cb){assert.equal(filter.filter,'recipient=eq.user');signal=cb;return this},
    subscribe(cb){status=cb;return this}}
  const client={channel:()=>channel,removeChannel:()=>{removed=true}}
  const stop=watchBusiness(client,'user',()=>reads++,env)
  const settle=()=>new Promise(resolve=>setTimeout(resolve,240))
  try{
    status('SUBSCRIBED');signal();signal();await settle()
    assert.equal(reads,1)
    env.document.hidden=true;signal();await settle()
    assert.equal(reads,1)
    env.document.hidden=false;env.document.dispatchEvent(new Event('visibilitychange'));await settle()
    assert.equal(reads,2)
    status('CHANNEL_ERROR');status('SUBSCRIBED');await settle()
    assert.equal(reads,3)
    signal();env.navigator.onLine=false;await settle()
    signal();await settle()
    assert.equal(reads,3)
    env.navigator.onLine=true;env.dispatchEvent(new Event('online'));await settle()
    assert.equal(reads,4)
  }finally{stop()}
  assert.equal(removed,true)
})

test('a developer can save a first profile while someone else edits preferences',()=>{
  const db=fixture()
  const patch=edit(db,dev,v=>{v.profiles[dev.id]={name:'QA'}})
  db.d.profiles.other={name:'Existing'}
  const updated=commit(db,dev,patch)
  assert.equal(updated.d.profiles[dev.id].name,'QA')
  assert.equal(updated.d.profiles.other.name,'Existing')
})
