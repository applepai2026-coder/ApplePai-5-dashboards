import test from 'node:test'
import assert from 'node:assert/strict'
import {financeInbox,comparison,ledgerState,payoutTotals} from '../src/features/admin/financeViews.js'

function fixture(){
 return {
  a:{invoices:[{id:'A',date:'2026-12-01',amount:60000}],receipts:[],requests:[],expenses:[],payouts:[]},
  s:{payments:[],teams:[],leads:[],deals:[]},d:{projects:[]}
 }
}
test('Full payments reach confirmation only after verification and leave it once marked paid',()=>{
 const db=fixture(),row={invoice:'A',amount:59999.99,status:'Verified'}
 db.a.receipts.push(row,{invoice:'A',amount:0.01,status:'Pending'})
 assert.equal(financeInbox(db)[0].total,0.01)
 assert.equal(financeInbox(db)[1].count,0)
 db.a.receipts[1].status='Verified'
 assert.equal(financeInbox(db)[1].count,1)
 db.a.invoices[0].paidAt='2026-12-03'
 assert.equal(financeInbox(db)[1].count,0)
})
test('Expense inbox separates review from reimbursement and excludes company costs',()=>{
 const db=fixture()
 db.a.expenses.push({status:'Pending',amount:200},{claimant:'p',amount:91,status:'Approved'},{status:'Approved',amount:400})
 assert.deepEqual(financeInbox(db).slice(3).map(r=>r.total),[200,91])
 db.a.expenses[1].reimbursement={date:'2026-12-14'}
 assert.equal(financeInbox(db)[4].count,0)
})
test('Partial payouts, reservations, locks and recoveries reconcile in paise',()=>{
 const rows=[
 {eligible:3000,received:500.55,available:1499.45},
 {eligible:7000,received:7000,available:0},
 {eligible:0,received:120,available:0,lockReason:'Refund'},
 {eligible:0,received:0,available:0}
 ]
 assert.deepEqual(rows.map(ledgerState),['Pending','Paid','Recovery','Locked'])
 assert.deepEqual(payoutTotals(rows),{paid:7620.55,pending:2499.45,recovery:120,available:1499.45})
})
test('Report windows use calendar dates across year boundaries',()=>{
 const db=fixture()
 assert.equal(comparison(db,'2027-01-03')[0][0],'2026-12-28')
 assert.equal(comparison(db,'2027-01')[0][0],'2026-08')
 assert.equal(comparison(db,'2026').at(-1)[1].outstanding,60000)
 assert.equal(comparison(db,'','2027-01-01').length,6)
})
