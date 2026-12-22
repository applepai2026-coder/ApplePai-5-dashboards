import test from 'node:test'
import assert from 'node:assert/strict'
import {assemble,merge,scope} from '../server/domain.js'
import {bugAction} from '../server/projects.js'
import {writeKey} from '../server/receipts.js'
import {recordDiff} from '../server/records.js'

const admin={id:'admin',role:'Admin',status:'Active'}
const dev={id:'developer',role:'Developer',status:'Active'}
const report={op:'bug',action:'report',id:'work',developer:dev.id,title:'Booking calendar',description:'The date picker closes on scroll.'}
function fixture(status){
  const db=assemble([],{})
  db.a.users=[admin,dev]
  db.d.projects.push({id:'work',developer:dev.id,status,events:[],fee:10000,payment:'Eligible'})
  return db
}

for(const status of ['Submitted','Completed']){
  test('report, synchronize and resolve a '+status+' project bug',()=>{
    const db=fixture(status), p=db.d.projects[0]
    const previous=p
    const key=writeKey(admin.id,{...report,requestId:crypto.randomUUID()})
    assert.equal(key.actor,admin.id)
    bugAction(db,admin,report)
    assert.throws(()=>bugAction(db,admin,report),{status:409})
    const bug=scope(db,dev,{}).projects[0].bugs[0]
    assert.equal(bug.stage,status)
    assert.equal(scope(db,{...dev,id:'another'},{}).projects.length,0)
    const fix={action:'fix',id:p.id,bugId:bug.id,resolution:'Corrected scroll handling.'}
    assert.throws(()=>bugAction(db,admin,fix),{status:403})
    assert.throws(()=>bugAction(db,{...dev,id:'another'},fix),{status:403})
    assert.throws(()=>bugAction(db,dev,{...fix,resolution:' '}),{status:422})
    bugAction(db,dev,fix)
    assert.throws(()=>bugAction(db,dev,fix),{status:409})
    assert.equal(scope(db,admin,{}).d.projects[0].bugs[0].resolution,fix.resolution)
    assert.equal(previous.bugs,undefined)
    assert.equal(bug.fixedAt,undefined)
    assert.equal(db.d.projects[0].status,status)
    assert.equal(db.d.projects[0].payment,previous.payment)
    const {writes}=recordDiff(db,[{kind:'projects',id:p.id,body:previous,position:0}])
    assert.equal(writes.find(w=>w.kind==='projects').body.bugs[0].fixedBy,dev.id)
    const forged=structuredClone(db)
    forged.d.projects[0].bugs=[]
    assert.throws(()=>merge(db,admin,{},forged),{status:403})
  })
}
test('bug reporting requires Admin, a submitted or completed project and the current assignee',()=>{
  const db=fixture('In progress')
  assert.throws(()=>bugAction(db,admin,report),{status:409})
  db.d.projects[0].status='Submitted'
  assert.throws(()=>bugAction(db,dev,report),{status:403})
  assert.throws(()=>bugAction(db,admin,{...report,developer:'other'}),{status:409})
  db.d.projects[0].selfDevelopment=true
  assert.throws(()=>bugAction(db,admin,report),{status:403})
})

test('Admin verifies and reopens a fix with retained history and scoped notices',()=>{
  const db=fixture('Completed')
  assert.throws(()=>bugAction(db,admin,{...report,due:'2026-02-30'}))
  bugAction(db,admin,{...report,priority:'Critical',due:'2027-01-01'})
  const issue=()=>db.d.projects[0].bugs[0]
  const args={id:'work',bugId:issue().id}
  assert.equal(scope(db,dev,{}).notices.length,1)
  assert.equal(scope(db,{...dev,id:'other'},{}).notices.length,0)
  bugAction(db,dev,{...args,action:'fix',resolution:'Fixed calendar'})
  const review={...args,action:'verify',fixedAt:issue().fixedAt}
  assert.throws(()=>bugAction(db,dev,review),{status:403})
  assert.throws(()=>bugAction(db,admin,{...review,fixedAt:1}),{status:409})
  bugAction(db,admin,review)
  assert.equal(issue().closedBy,admin.id)
  assert.throws(()=>bugAction(db,admin,review),{status:409})
  bugAction(db,admin,{...review,action:'reopen',reason:'Still fails on mobile'})
  assert.equal(issue().history[0].resolution,'Fixed calendar')
  assert.equal(issue().fixedAt,undefined)
  assert.deepEqual(scope(db,dev,{}).notices.map(n=>n.text.split(' · ').at(-2)),
    ['Bug reopened','Fix verified','Bug reported'])
  assert.equal(scope(db,{...dev,id:'other'},{}).notices.length,0)
})
test('Admin handles own development without creating a developer fee',()=>{
  const db=fixture('Submitted')
  const p=db.d.projects[0]
  Object.assign(p,{selfDevelopment:true,developer:admin.id,fee:0})
  bugAction(db,admin,{...report,developer:admin.id})
  bugAction(db,admin,{action:'fix',id:p.id,bugId:db.d.projects[0].bugs[0].id,resolution:'Fixed'})
  assert.equal(db.d.projects[0].fee,0)
  assert.equal(db.d.projects[0].bugs[0].fixedBy,admin.id)
})
