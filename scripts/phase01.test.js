import test from 'node:test'
import assert from 'node:assert/strict'
import {assemble,scope} from '../server/domain.js'
import {financial,projectAccounts,ledger} from '../src/features/admin/model.js'
import {feeSummary} from '../src/features/developer/model.js'
import {quote,defaults,deliveryStep} from '../src/features/ownerPricing.js'
import {ranges,supportStart,supportUntil} from '../src/features/ownerRules.js'
import {canDevelop,reconcile,markPaid} from '../src/features/business.js'

const date='2026-12-22'
function fixture(total){
  const db=assemble([],{})
  db.s.deals.push({id:'s',ownerRequired:true,planConfirmed:true,status:'Approved',created:date,price:60000,approvedTotal:total})
  db.a.invoices.push({id:'s',amount:total,date})
  db.a.receipts.push({id:'r',invoice:'s',amount:total,date,status:'Verified'})
  return db
}
test('Approved plan revenue includes required domain, database and design exactly once',()=>{
  for(const branches of ranges.slice(0,3))for(const years of [1,2,3])for(const designCode of [undefined,'NO4006']){
    const {total}=quote({branches,years,designCode},defaults)
    assert.equal(total,[38000,60000,70000][ranges.indexOf(branches)]+defaults.domain[years-1]+(branches===ranges[2]?20000:0)+(designCode?4000:0))
    const db=fixture(total)
    const invoice=db.a.invoices[0]
    db.a.receipts[0].amount-=1
    assert.throws(()=>markPaid(db,invoice,date))
    assert.equal(financial(db).settled,0)
    db.a.receipts[0].amount++
    markPaid(db,invoice,date)
    const f=financial(db,date.slice(0,7))
    assert.deepEqual([f.booked,f.settled,f.receipts,f.profit,projectAccounts(db)[0].profit],Array(5).fill(total))
    assert.equal(financial(db,'2025').settled,0)
  }
})
test('Owner handover releases fees together and a payment hold locks them again',()=>{
  const db=fixture(85200), sale=db.s.deals[0]
  assert(!canDevelop(sale))
  markPaid(db,db.a.invoices[0],date)
  assert(canDevelop(sale))
  assert(!canDevelop({...sale,planConfirmed:false}))
  db.s.payments.push({id:'m',sale:'s',amount:3000,partnerAmount:7000,partnerPaid:0,paid:0,created:date})
  db.d.projects.push({id:'p',sale:'s',developer:'dev',status:'Completed',fee:10000,payment:'Eligible',transactions:[{date,status:'Approved'}]})
  function balances(expected){
    reconcile(db)
    const view=scope(db,{id:'dev',role:'Developer'},{})
    assert.equal(feeSummary(view.projects).pending,expected/2)
    assert.equal(financial(db).pending,expected)
    assert.equal(ledger(db).reduce((t,l)=>t+l.available,0),expected)
    assert.equal(financial(db).profit,projectAccounts(db)[0].profit)
  }
  balances(0)
  sale.handoverVerified=true
  balances(20000)
  sale.paymentHold=true
  db.a.invoices[0].paymentReview=true
  balances(0)
  assert(!canDevelop(sale))
})
test('Revision stays in development and link creation does not use owner support time',()=>{
  for(const status of ['Revision requested','Revision required'])assert.equal(deliveryStep({paid:true,status}),1)
  const project={handover:{date:'2026-01-05'}}, sale={ownerRequired:true}
  assert.equal(supportStart(project,sale),undefined)
  project.handover.confirmedDate='2026-01-31'
  assert.equal(supportUntil(supportStart(project,sale)),'2026-02-28')
  assert.equal(supportStart(project,{}),'2026-01-05')
})
