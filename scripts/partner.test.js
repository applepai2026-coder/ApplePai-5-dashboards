import test from 'node:test'
import assert from 'node:assert/strict'
import { taskList, salesStage, statement } from '../src/features/partner/fieldWork.js'

test('Open tasks put overdue work first and exclude history', () => {
  const today = '2026-12-18'
  const rows = [
    { status: 'Accepted', date: today },
    { status: 'Completed', date: today },
    { status: 'Assigned', date: '2026-12-20' },
    { status: 'In progress', date: '2026-12-12' },
    { status: 'Cancelled', date: today },
  ]
  assert.deepEqual(taskList(rows, 'Open', today), [rows[3], rows[0], rows[2]])
  assert.deepEqual(taskList(rows, 'Today', today), [rows[0]])
  assert.deepEqual(taskList(rows, 'Cancelled', today), [rows[4]])
})

test('Quote approval alone stays pending in My sales', () => {
  assert.equal(salesStage({ status: 'Approved' }), 'Pending')
  assert.equal(salesStage({ status: 'Approved', paidAt: '2026-12-18' }), 'Paid')
  assert.equal(salesStage({ status: 'Rejected' }), 'Rejected')
})

test('Partner statements use eligibility dates and keep older transfers actionable', () => {
  const older = { created: '2026-10-01', earnedAt: '2026-11-01', partnerEligible: 7000,
    partnerPaid: 0, transfer: { amount: 7000 } }
  const partial = { created: '2026-11-01', earnedAt: '2026-12-01', partnerEligible: 7000, partnerPaid: 2000 }
  const locked = { created: '2026-12-02', partnerEligible: 0, partnerPaid: 0,
    lockReason: 'Reversed', transfer: { amount: 7000 } }
  const totals = statement([older, partial, locked], '2026-12')
  assert.equal(totals.earned, 7000)
  assert.equal(totals.pending, 5000)
  assert.equal(totals.received, 2000)
  assert.deepEqual(totals.transfers, [older])
})
