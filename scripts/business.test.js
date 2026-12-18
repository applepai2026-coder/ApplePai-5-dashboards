import test from 'node:test'
import assert from 'node:assert/strict'
import { approveSale, financial, ledger, load, persist } from '../src/features/admin/model.js'
import { CRM, approveDelivery, markPaid, reconcile, successful, partnerTransfer,
  confirmTransfer, settleDistributor } from '../src/features/business.js'

const date = '2026-12-18'
function fixture() {
  const deal = { id: 'sale', status: 'Pending', price: CRM.price, lead: 'salon', team: 'team', partner: 'rep' }
  const db = {
    s: { leads: [{ id: 'salon', name: 'Salon' }], teams: [{ id: 'team', distributor: 'dist' }],
      deals: [deal], payments: [], alerts: [] },
    a: { invoices: [], receipts: [], requests: [], payouts: [], expenses: [] },
    d: { projects: [] },
  }
  approveSale(db, deal)
  const invoice = db.a.invoices[0]
  const payment = db.s.payments[0]
  function receipt(amount, status = 'Verified') {
    db.a.receipts.push({ invoice: deal.id, status, amount, date })
    reconcile(db)
  }
  return { db, deal, invoice, payment, receipt }
}

test('Only full verified payment plus explicit Admin confirmation counts as won', () => {
  const { db, deal, invoice, receipt, payment } = fixture()
  assert.equal(invoice.amount, 60000)
  assert.throws(() => approveSale(db, deal))
  assert.throws(() => approveSale(db, { ...deal, id: 'second', status: 'Pending' }))
  receipt(20000)
  assert.throws(() => markPaid(db, invoice, date))
  receipt(30000)
  receipt(10000, 'Pending')
  assert.throws(() => markPaid(db, invoice, date))
  assert.equal(financial(db).outstanding, 10000)
  db.a.receipts.at(-1).status = 'Verified'
  reconcile(db)
  assert.equal(successful(deal), false)
  assert.equal(financial(db).booked, 60000)
  assert.equal(financial(db).settled, 0)
  assert.equal(financial(db).commissions, 0)
  assert.equal(financial(db).pending, 0)
  assert.throws(() => settleDistributor(db, payment.id, 'UTR', date))
  markPaid(db, invoice, date)
  assert.equal(successful(deal), true)
  assert.equal(financial(db).settled, 60000)
  assert.equal(financial(db).commissions, 10000)
  assert.equal(payment.eligible, 3000)
  assert.equal(payment.partnerEligible, 7000)
  assert.throws(() => markPaid(db, invoice, date))
  assert.equal(financial(db).pending, 10000)
  assert.equal(db.a.invoices.length, 1)
})

test('One distributor transfer, partner receipt tracked independently of company cash', () => {
  const { db, invoice, receipt, payment } = fixture()
  receipt(60000)
  markPaid(db, invoice, date)
  assert.throws(() => partnerTransfer(payment, 'ref', date))
  settleDistributor(db, payment.id, 'UTR', date)
  assert.equal(financial(db).cash, 50000)
  assert.equal(payment.partnerPaid, 0)
  assert.throws(() => settleDistributor(db, payment.id, 'again', date))
  const sent = partnerTransfer(payment, 'ref', date)
  assert.throws(() => partnerTransfer(sent, 'again', date))
  const confirmed = confirmTransfer(sent, date)
  db.s.payments[0] = confirmed
  assert.equal(confirmed.partnerPaid, 7000)
  assert.throws(() => confirmTransfer(confirmed, date))
  assert.equal(financial(db).cash, 50000)
  assert.equal(financial(db).pending, 0)
})

test('A verified refund cancels outstanding requests and requires new confirmation', () => {
  const { db, deal, invoice, receipt, payment } = fixture()
  receipt(60000)
  markPaid(db, invoice, date)
  db.a.requests.push({ item: payment.id + 'Partner', status: 'Pending', amount: 1000 })
  assert.throws(() => settleDistributor(db, payment.id, 'transfer', date))
  receipt(-500)
  assert.equal(db.a.requests[0].status, 'Cancelled')
  assert.equal(successful(deal), false)
  assert.equal(financial(db).pending, 0)
  receipt(500)
  assert.equal(financial(db).pending, 0)
  markPaid(db, invoice, date)
  assert.equal(financial(db).pending, 10000)
})

test('A refund after payout flags recovery without erasing prior cash movements', () => {
  const { db, invoice, receipt, payment } = fixture()
  receipt(60000)
  markPaid(db, invoice, date)
  settleDistributor(db, payment.id, 'UTR', date)
  receipt(-0.01)
  const totals = financial(db)
  assert.equal(totals.commissions, 0)
  assert.equal(totals.settled, 0)
  assert.equal(totals.recovery, 10000)
  assert.equal(totals.cash, 49999.99)
  assert.throws(() => partnerTransfer(payment, 'transfer', date))
  receipt(0.01)
  markPaid(db, invoice, date)
  assert.equal(financial(db).recovery, 0)
  assert.equal(financial(db).pending, 0)
  assert.throws(() => settleDistributor(db, payment.id, 'duplicate', date))
})

test('Developer approval is independent of customer collections', () => {
  const { db, receipt, invoice } = fixture()
  const project = { id: 'p', status: 'In progress', fee: CRM.developer, transactions: [], sale: invoice.id }
  db.d.projects.push(project)
  assert.throws(() => approveDelivery(project, date))
  project.status = 'Submitted'
  approveDelivery(project, date)
  assert.throws(() => approveDelivery(project, date))
  assert.equal(ledger(db).find(r => r.role === 'Developer').available, 10000)
  receipt(60000)
  markPaid(db, invoice, date)
  assert.equal(project.customerPaidAt, date)
  assert.equal(financial(db).gross, 40000)
})

test('Shared session reload upgrades legacy amounts and closes manual eligibility', () => {
  const items = new Map()
  globalThis.sessionStorage = {
    getItem: key => items.get(key) ?? null,
    setItem: (key, data) => items.set(key, data),
  }
  const db = load()
  const deal = db.s.deals.find(d => d.status === 'Pending')
  approveSale(db, deal)
  const payment = db.s.payments[0]
  payment.partnerAmount = 6000
  payment.eligible = 3000
  db.d.projects[0].fee = 18000
  persist(db)
  const restored = load()
  assert.equal(restored.s.payments[0].partnerAmount, 7000)
  assert.equal(restored.s.payments[0].eligible, 0)
  assert.equal(restored.d.projects[0].fee, 10000)
  assert.equal(restored.s.payments.length, db.s.payments.length)
})
