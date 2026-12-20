import { successful } from '../business.js'
import { states } from './data.js'

export const active = task => states.slice(0, 3).includes(task.status)
export const needsTransfer = row => !row.lockReason && !row.transfer && row.partnerFunded > row.partnerPaid

export function saleStatus(deal) {
  if (successful(deal)) return 'Paid'
  if (deal.status === 'Approved') return 'Awaiting payment confirmation'
  return deal.status === 'Pending' ? 'Under review' : deal.status
}

export function canAssign(db, id) {
  return !db.leads?.some(l=>l.id===id&&l.rejectedAt)&&!db.tasks.some(t => t.lead === id && active(t)) &&
    !db.deals.some(d => d.lead === id && d.status !== 'Rejected')
}

export function assignmentStatus(previous, partner, cancel) {
  if (cancel) return 'Cancelled'
  return previous.partner === partner && previous.status ? previous.status : 'Assigned'
}
