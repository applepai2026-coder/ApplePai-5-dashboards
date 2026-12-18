import test from 'node:test'
import assert from 'node:assert/strict'
import { assignmentStatus, canAssign, needsTransfer, saleStatus } from '../src/features/distributor/sales.js'

test('Reassigning restarts field work and editing retains partner progress', () => {
  const task = { partner: 'a', status: 'In progress' }
  assert.equal(assignmentStatus(task, 'a'), 'In progress')
  assert.equal(assignmentStatus(task, 'b'), 'Assigned')
  assert.equal(assignmentStatus(task, 'a', true), 'Cancelled')
  assert.equal(assignmentStatus({}, 'a'), 'Assigned')
})

test('Open tasks and active sales stay out of the available salon list', () => {
  const db = { tasks: [{ lead: 's', status: 'Accepted' }], deals: [] }
  assert.equal(canAssign(db, 's'), false)
  db.tasks[0].status = 'Completed'
  assert.equal(canAssign(db, 's'), true)
  for (const status of ['Pending', 'Approved', 'Rejected']) {
    db.deals = [{ lead: 's', status }]
    assert.equal(canAssign(db, 's'), status === 'Rejected')
  }
})

test('Only confirmed sales show as paid, and only funded balances need a transfer', () => {
  const deal = { status: 'Approved' }
  assert.equal(saleStatus(deal), 'Awaiting payment confirmation')
  assert.equal(saleStatus({ ...deal, paidAt: '2026-12-18' }), 'Paid')
  const row = { partnerFunded: 7000, partnerPaid: 0 }
  assert.equal(needsTransfer(row), true)
  assert.equal(needsTransfer({ ...row, transfer: { amount: 7000 } }), false)
  assert.equal(needsTransfer({ ...row, partnerPaid: 7000 }), false)
  assert.equal(needsTransfer({ ...row, lockReason: 'Reversed' }), false)
})
