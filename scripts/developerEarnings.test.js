import test from 'node:test'
import assert from 'node:assert/strict'
import { earningsReport } from '../src/features/developer/model.js'
import { assemble, scope } from '../server/domain.js'

const job=(date,partial=0)=>({
  name:date,status:'Completed',payment:partial===10000?'Received':'Eligible',
  transactions:[{date,status:'Approved'}],fee:10000,partial
})
const jobs=[job('2024-02-29',4000),job('2024-02-10',10000),job('2024-01-01'),job('2023-12-30')]
test('developer chart, payment lists and totals use the same approval period',()=>{
  for(const [period,earned,received,count] of [
    ['2024-02-29',10000,4000,1],['2024-02',20000,14000,5],['2024',30000,14000,12],['2023-02',0,0,4]
  ]){
    const report=earningsReport(jobs,period)
    assert.equal(report.bars.length,count)
    assert.equal(report.earned,earned)
    assert.equal(report.received,received)
    assert.equal(report.rows.length,earned/10000)
    for(const key of ['earned','pending','received'])
      assert.equal(report.bars.reduce((sum,b)=>sum+b[key],0),report[key])
  }
})

test('developer examples are scoped and kept out of business projects and payouts',()=>{
  const prefs={developerExamples:{dev:jobs}}
  const db=assemble([],prefs)
  const dev=scope(db,{role:'Developer',id:'dev'},prefs)
  assert.deepEqual(dev.exampleProjects,jobs)
  assert.deepEqual(dev.projects,[])
  assert.deepEqual(dev.finance.transfers,[])
  assert.equal(scope(db,{role:'Developer',id:'other'},prefs).exampleProjects,undefined)
  assert.deepEqual(scope(db,{role:'Admin'},prefs).d.projects,[])
})
