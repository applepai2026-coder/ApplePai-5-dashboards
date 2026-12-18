import { successful } from '../business.js'
import { states } from '../distributor/data.js'

export function taskGroup(task, today) {
  if (!states.slice(0, 3).includes(task.status)) return task.status
  return task.date < today ? 'Overdue' : task.date === today ? 'Today' : 'Upcoming'
}

export function taskList(tasks, filter, today) {
  const open = t => states.slice(0, 3).includes(t.status)
  return tasks.filter(t => {
    if (filter === 'Open') return open(t)
    return taskGroup(t, today) === filter
  }).sort((a, b) => open(a) ? a.date.localeCompare(b.date) : b.date.localeCompare(a.date))
}

export function salesStage(deal) {
  if (successful(deal)) return 'Paid'
  if (deal.status === 'Rejected') return 'Rejected'
  return 'Pending'
}

export function statement(payments, period) {
  const rows = payments.filter(r => (r.earnedAt || r.created).startsWith(period))
    .sort((a, b) => (b.earnedAt || b.created).localeCompare(a.earnedAt || a.created))
  return {
    rows,
    earned: rows.reduce((n, r) => n + r.partnerEligible, 0),
    received: rows.reduce((n, r) => n + r.partnerPaid, 0),
    pending: rows.reduce((n, r) => n + Math.max(0, r.partnerEligible - r.partnerPaid), 0),
    transfers: payments.filter(r => r.transfer && !r.lockReason),
  }
}
