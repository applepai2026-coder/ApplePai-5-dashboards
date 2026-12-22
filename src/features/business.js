import {canRelease} from './ownerPricing.js'

export function canDevelop(sale) {
  return !!(sale?.status === 'Approved' && sale.paidAt && !sale.paymentHold &&
    (!sale.ownerRequired || sale.planConfirmed))
}

// Only expose the reason to developers, never the customer's invoice or plan.
export function projectLocks(sale) {
  const workLock = canDevelop(sale) ? '' : sale?.paymentHold ? 'Payment under review' : 'Awaiting confirmed payment'
  const feeLock = canRelease(sale) ? '' : workLock || 'Awaiting verified handover'
  return {workLock, feeLock}
}

export const CRM = Object.freeze({
  id: 'crm',
  name: 'Salon CRM',
  price: 60000,
  distributor: 3000,
  partner: 7000,
  developer: 10000,
})

export const successful = (deal) => deal.status === 'Approved' && Boolean(deal.paidAt)

export function paid(admin, id) {
  const paise = admin.receipts.reduce((total, receipt) => {
    if (receipt.invoice !== id || receipt.status !== 'Verified') return total
    return total + Math.round(receipt.amount * 100)
  }, 0)
  return paise / 100
}

export function fullyPaid(admin, invoice) {
  return !invoice?.paymentReview && invoice?.amount > 0 && paid(admin, invoice.id) === invoice.amount
}

export function markPaid(db, invoice, date) {
  const sale = db.s.deals.find(d => d.id === invoice.id)
  if(db.a.receipts.some(r=>r.invoice===invoice.id&&r.status==='Pending'&&r.amount<0))
    throw Error('Review the pending reversal before confirming payment.')
  if (sale?.status !== 'Approved' || invoice.paidAt || !fullyPaid(db.a, invoice))
    throw new Error('Verify the full approved invoice before marking the project paid.')
  invoice.paidAt = date
  reconcile(db)
}

export function approveDelivery(project, date) {
  if (project.status !== 'Submitted') throw new Error('Review a submitted delivery first.')
  project.status = 'Completed'
  project.payment = 'Eligible'
  project.transactions.unshift({ date, status: 'Eligible' }, { date, status: 'Approved' })
}

// Project billing and delivery have independent approval dates. Recompute the
// spendable amounts after every verification, including a negative receipt.
export function reconcile({ a, s, d }) {
  const sales = new Map(s.deals.map(sale => [sale.id, sale]))
  const invoices = new Map(a.invoices.map(invoice => [invoice.id, invoice]))
  for (const sale of s.deals) {
    const invoice = invoices.get(sale.id)
    if (invoice && !fullyPaid(a, invoice)) delete invoice.paidAt
    sale.paidAt = invoice?.paidAt || ''
  }
  for (const project of d.projects) {
    const sale = sales.get(project.sale)
    project.customerPaidAt = sale?.paidAt || ''
    Object.assign(project, projectLocks(sale))
    if (project.feeLock) {
      for (const request of a.requests) {
        if (request.status === 'Pending' && request.item === project.id) request.status = 'Cancelled'
      }
    }
    if (project.status === 'Completed' && project.payment === 'Approved') project.payment = 'Eligible'
  }
  for (const row of s.payments) {
    const sale = sales.get(row.sale)
    const waiting = sale?.ownerRequired && !sale.handoverVerified && successful(sale)
    const active = sale && successful(sale) && !row.reversed && canRelease(sale)
    row.partnerFunded ??= row.partnerPaid || 0
    row.earnedAt = active ? sale.paidAt : ''
    row.eligible = active ? row.amount : 0
    row.partnerEligible = active ? row.partnerAmount : 0
    row.lockReason = row.reversed ? 'Reversed' : active ? '' : sale?.paymentHold ? 'Payment under review' : waiting ? 'Awaiting verified handover' :
      fullyPaid(a, invoices.get(row.sale)) ? 'Awaiting Admin confirmation' : 'Awaiting full payment'
    if (!active) {
      for (const request of a.requests) {
        if (request.status === 'Pending' && [row.id + 'Distributor', row.id + 'Partner'].includes(request.item))
          request.status = 'Cancelled'
      }
    }
  }
}

export function partnerTransfer(row, reference, date) {
  const value = row.partnerFunded - row.partnerPaid
  if (row.lockReason || value <= 0 || row.transfer || !reference.trim())
    throw new Error('Check funding, payment status and transfer reference.')
  return { ...row, transfer: { amount: value, reference: reference.trim(), date } }
}

export function confirmTransfer(row, date) {
  const transfer = row.transfer
  if (!transfer || transfer.amount <= 0 || row.partnerPaid + transfer.amount > row.partnerFunded)
    throw new Error('Check the pending transfer.')
  return {
    ...row, partnerPaid: row.partnerPaid + transfer.amount,
    partnerReference: transfer.reference, partnerPaidAt: date, transfer: null,
    transfers: [...(row.transfers || []), { ...transfer, confirmed: date }],
  }
}

// A single bank transfer funds both shares. Store its two ledger lines under
// the same reference so cash totals count exactly one transfer.
export function settleDistributor(db, source, reference, date) {
  const { s, a } = db
  const row = s.payments.find(item => item.id === source)
  const sale = s.deals.find(item => item.id === row?.sale)
  const invoice = a.invoices.find(item => item.id === sale?.id)
  const ref = reference.trim()
  if (!sale || !successful(sale) || !invoice?.paidAt || !fullyPaid(a, invoice) || row.reversed || !canRelease(sale))
    throw new Error('Verify payment and mark the project paid first.')
  if (!ref || a.payouts.some(item => item.reference === ref))
    throw new Error('Enter a unique transfer reference.')
  const name = s.leads.find(lead => lead.id === row.lead)?.name
  const parts = [
    { role: 'Distributor', amount: row.amount - row.paid },
    { role: 'Partner', amount: row.partnerAmount - row.partnerFunded },
  ]
  if(!row.partnerAmount)parts.pop()
  if (parts.some(part => part.amount <= 0 || a.requests.some(request =>
    request.status === 'Pending' && request.item === source + part.role)))
    throw new Error('Check previous transfers and pending payout requests.')
  const entries = parts.map(part => ({
    id: crypto.randomUUID(), item: source + part.role, name: name + ' · ' + part.role,
    date, reference: ref, amount: part.amount,
  }))
  a.payouts.unshift(...entries)
  Object.assign(row, {
    paid: row.amount, paidAt: date, reference: ref,
    partnerFunded: row.partnerAmount, fundingReference: ref, fundedAt: date,
  })
}
