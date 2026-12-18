import { partnerTransfer, CRM } from '../business'
import { needsTransfer, saleStatus, canAssign } from './sales'
import { Wallet } from 'lucide-react'
import { useState } from 'react'
import { states, day, overdue, money, stages } from './data'
import { useDesk, List, total, active, statusOf } from './Workspace'

function Earnings({ rows }) {
  const eligible = total(rows, 'eligible')
  const outstanding = rows.reduce((n, r) => n + Math.max(0, r.eligible - r.paid), 0)
  const paid = total(rows, 'paid')
  const transfers = rows.filter(r => r.transfer || needsTransfer(r))
  const review = rows.filter(r => r.lockReason && (r.paid || r.partnerFunded))
  return (
    <>
      <div className="dWallet">
        <div>
          <Wallet size={22} />
          Your commission
        </div>
        <strong>{money(eligible)}</strong>
        <progress aria-label="Received commission" max={eligible || 1} value={paid} />
        <div>
          {money(paid)} received · {money(outstanding)} pending
        </div>
      </div>
      <div className="dCard">
        <h3>Partner transfers</h3>
        <p>For each paid sale, keep {money(CRM.distributor)} and transfer {money(CRM.partner)} to the partner once funded. Record the reference after sending the money.</p>
        {transfers.map(row => <Transfer key={row.id} row={row} />)}
        {!transfers.length && <p>No transfers due or awaiting confirmation.</p>}
        {!!review.length && <p role="status">Payments under review · {review.length}. Check the statement before sending funds.</p>}
      </div>
    </>
  )
}
function Transfer({ row }) {
  const { name, commit, db } = useDesk()
  return (
    <form className="rank transferRow" onSubmit={event => {
      event.preventDefault()
      const input = event.currentTarget.elements.reference
      const reference = input.value.trim()
      const duplicate = db.payments.some(p => p.transfer?.reference === reference ||
        p.partnerReference === reference || p.transfers?.some(t => t.reference === reference))
      if (!reference || duplicate) {
        input.setCustomValidity('Enter a unique transfer reference.')
        input.reportValidity()
        return
      }
      commit('payments', partnerTransfer(row, reference, day()))
    }}>
      <b>{name(row.partner)} · {name(row.lead)} · {money(row.partnerFunded - row.partnerPaid)}</b>
      {row.transfer ? <small>Awaiting partner confirmation · {row.transfer.reference}</small> : <>
        <input name="reference" aria-label="Partner transfer reference" required placeholder="Transfer reference"
          onChange={e => e.target.setCustomValidity('')} />
        <button className="dBtn primaryD" type="submit">Record transfer</button>
      </>}
    </form>
  )
}

export default function Operations({ type, initial }) {
  const { db, data, name } = useDesk()
  const [filter, setFilter] = useState(initial || '')
  const [query, search] = useState('')
  const options = {
    leads: ['Unassigned', ...stages],
    partners: ['Active', 'Pending', 'Inactive'],
    tasks: ['Open', 'Overdue', ...states, 'Cancelled'],
    meetings: ['Upcoming', 'Demo request', 'Proposed', 'Confirmed', 'Held', 'No show', 'Cancelled'],
    deals: ['Under review', 'Awaiting payment confirmation', 'Paid', 'Rejected'],
    payments: ['Paid', 'Partly paid', 'Eligible', 'Awaiting full payment', 'Awaiting Admin confirmation', 'Reversed'],
  }
  function matches(r) {
    if (!filter) return true
    if (type === 'deals') return saleStatus(r) === filter
    if (filter === 'Unassigned') return canAssign(db, r.id)
    if (filter === 'Overdue') return overdue(r)
    if (filter === 'Open') return active(r)
    if (filter === 'Upcoming') return r.date >= day() && ['Proposed', 'Confirmed'].includes(r.status)
    if (filter === 'Demo request') return r.type === filter
    return (type === 'payments' ? statusOf(r) : r.status) === filter
  }
  const rows = data[type].filter(
    (r) =>
      matches(r) &&
      [...Object.values(r), name(r.lead), name(r.partner), name(r.team)]
        .join(' ')
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
  )
  if (type === 'meetings' || type === 'tasks') {
    const first = r => type === 'tasks' ? active(r) : r.date >= day() && ['Proposed', 'Confirmed'].includes(r.status)
    rows.sort((a, b) => Number(first(b)) - Number(first(a)) ||
      (first(a) ? 1 : -1) * (a.date + (a.time || '')).localeCompare(b.date + (b.time || '')))
  }
  if (type === 'payments') rows.sort((a,b) => (b.earnedAt || b.created).localeCompare(a.earnedAt || a.created))
  return (
    <>
      {type === 'payments' && <Earnings rows={data.payments} />}
      <div className="dCard">
        {type === 'deals' && <p>Sales count once Admin verifies full payment and marks the project paid.</p>}
        {type === 'payments' && <h3>Commission statement</h3>}
        <div className="dActions">
          <input
            type="search"
            placeholder="Search records"
            aria-label="Search records"
            value={query}
            onChange={(e) => search(e.target.value)}
          />
          {options[type] && (
            <select value={filter} aria-label="Status" onChange={(e) => setFilter(e.target.value)}>
              <option value="">All statuses</option>
              {options[type].map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          )}
        </div>
        <div className={type === 'teams' ? 'recordGrid' : 'recordList'}>
          <List type={type} rows={rows} />
        </div>
      </div>
    </>
  )
}
