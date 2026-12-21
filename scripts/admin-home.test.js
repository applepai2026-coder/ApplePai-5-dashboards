import {test} from 'node:test'
import assert from 'node:assert/strict'
import {periodStats,workQueues} from '../src/features/admin/home.js'
import {financial} from '../src/features/admin/model.js'

function fixture(){
  return {
    a:{enquiries:[],expenses:[],receipts:[],invoices:[],payouts:[],requests:[]},
    s:{payments:[],tasks:[],visits:[],meetings:[],teams:[],leads:[{id:'l',name:'Studio'}],deals:[]},
    d:{projects:[]}
  }
}
test('Home routes the salon to its next action without creating a second assignment',()=>{
  const db=fixture()
  assert.equal(workQueues(db).Unassigned.length,1)
  db.s.deals.push({id:'s',lead:'l',status:'Approved'})
  assert.equal(workQueues(db)['Ready for payment'][0].page,'projects?lead=l')
  db.s.deals[0].paidAt='2026-01-01'
  assert.equal(workQueues(db)['Ready for payment'].length,0)
  assert.equal(workQueues(db).Development[0].id,'s')
  const p={id:'p',sale:'s',status:'New assignment',due:'2020-01-01'}
  db.d.projects.push(p)
  assert.equal(workQueues(db).Development.length,1)
  assert.equal(workQueues(db).Overdue[0].id,'p')
  p.status='Submitted'
  assert.equal(workQueues(db).Submitted.length,1)
  p.status='Completed'
  assert.equal(workQueues(db).Handover.length,0)
  p.customerPaidAt='2026-01-01'
  assert.equal(workQueues(db).Handover.length,1)
  p.handover={date:'2026-01-02'}
  assert.equal(workQueues(db).Handover.length,0)
  assert.equal(workQueues(db).Delivered.length,1)
})
test('Monthly and yearly statistics agree with Finance across calendar boundaries',()=>{
  const db=fixture()
  db.s.deals.push({status:'Approved',paidAt:'2023-12-20',price:60000},{status:'Approved',paidAt:'2024-02-29',price:60000})
  const month=periodStats(db,'2024-02')
  assert.equal(month.points.length,29)
  assert.equal(month.points[28].values[0],60000)
  assert.equal(periodStats(db,'2024-01').change,-60000)
  const annual=periodStats(db,'2024')
  assert.equal(annual.points.length,12)
  assert.deepEqual(annual.stats,financial(db,'2024'))
  assert.equal(annual.change,0)
})
