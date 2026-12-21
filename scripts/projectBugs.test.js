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
