import test from 'node:test'
import assert from 'node:assert/strict'
import { queues } from '../src/features/admin/model.js'
import { markPaid, reconcile } from '../src/features/business.js'

function fixture() {
  const invoice = { id: 'sale', amount: 60000, lead: 'salon' }
  const db = {
    a: { users: [], enquiries: [], invoices: [invoice], receipts: [], requests: [], expenses: [] },
    s: { partners: [], deals: [{ id: invoice.id, status: 'Approved' }], payments: [] },
    d: { projects: [] },
  }
  const queue = name => queues(db).find(([label]) => label === name)[2]
  return { db, invoice, queue }
}

test('Admin inbox separates receipt checks from project payment confirmation', () => {
  const { db, invoice, queue } = fixture()
  const receipt = { invoice: invoice.id, status: 'Pending', amount: 60000 }
  db.a.receipts.push(receipt)
  assert.deepEqual(queue('Verify payments'), [receipt])
  assert.equal(queue('Mark projects paid').length, 0)
  receipt.status = 'Verified'
  receipt.amount = 59999.99
  assert.equal(queue('Mark projects paid').length, 0)
  receipt.amount = 60000
  assert.deepEqual(queue('Mark projects paid'), [invoice])
  assert.equal(queue('Verify payments').length, 0)
  markPaid(db, invoice, '2026-12-18')
  assert.equal(queue('Mark projects paid').length, 0)
  db.a.receipts.push({ ...receipt, amount: -1000 })
  reconcile(db)
  assert.equal(queue('Mark projects paid').length, 0)
  db.a.receipts.push({ ...receipt, amount: 1000 })
  assert.deepEqual(queue('Mark projects paid'), [invoice])
})

test('Admin sees each project once for unanswered blockers', () => {
  const { db, queue } = fixture()
  const p = { status: 'In progress', due: '2099-01-01', blockers: [{}, {}] }
  db.d.projects.push(p)
  assert.deepEqual(queue('Project blockers'), [p])
  p.blockers[0].feedback = 'Try again'
  p.blockers[1].closed = true
  assert.equal(queue('Project blockers').length, 0)
  p.status = 'Cancelled'
  p.blockers.push({})
  assert.equal(queue('Project blockers').length, 0)
})
