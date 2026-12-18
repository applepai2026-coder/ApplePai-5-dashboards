import { successful } from '../business'
import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { motion } from 'motion/react'
import { Users, TrendingUp, Folders, Wallet, ArrowRight, ChevronRight } from 'lucide-react'
import { money, day } from '../distributor/data'
import { late, month } from '../developer/model'
import { financial, active, by, queues } from './model'
import { Stats, Info, List, RecordLink, useAdmin } from './ui'
import { Chart } from './Finance'

export function Approvals() {
  const { db, match, count } = useAdmin()
  const [params, change] = useSearchParams()
  const groups = queues(db)
  const queue = params.get('queue')
  const selected = groups.some(([name]) => name === queue) ? queue : ''
  const { s, a } = db
  const salon = r => by(s.leads, r.lead || by(a.invoices, r.invoice)?.lead)?.name
  return (
    <>
      <div className="acActions acQueueControls">
        <select
          aria-label="Approval category"
          value={selected}
          onChange={(e) => change(e.target.value ? { queue: e.target.value } : {})}
        >
          <option value="">All categories ({count})</option>
          {groups.map(([name, , rows]) => (
            <option key={name} value={name}>
              {name} ({rows.length})
            </option>
          ))}
        </select>
        {selected && <button onClick={() => change({})}>Show all</button>}
      </div>
      {groups
        .filter(([name]) => !selected || name === selected)
        .map(([name, page, rows]) => {
          const filtered = rows.filter((r) => match(r, salon(r)))
          return filtered.length ? (
            <div key={name}>
              <h2>
                {name} · {filtered.length}
              </h2>
              <List
                rows={filtered}
                render={(r) => (
                  <Info
                    title={r.salon || r.name || salon(r) || r.reference || r.vendor}
                    sub={[
                      r.reference,
                      r.scope,
                      r.topic,
                      r.due,
                      r.email,
                      r.price && money(r.price),
                      r.amount && money(r.amount),
                      r.category,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  >
                    <RecordLink page={page} id={r.id} />
                  </Info>
                )}
              />
            </div>
          ) : null
        })}
      {!groups.some(([name, , rows]) => (!selected || name === selected) && rows.length) && (
        <p>All caught up.</p>
      )}
    </>
  )
}
export function Overview() {
  const {
    db,
    db: { s, d, a },
    people,
    go,
    count,
  } = useAdmin()
  const [period, set] = useState('month')
  const prefix = period === 'month' ? month() : period === 'year' ? day().slice(0, 4) : ''
  const f = financial(db, prefix)
  const all = financial(db)
  const previous = financial(db, month(-1))
  const projects = d.projects.filter(active)
  const won = s.deals.filter(successful)
  const cards = [
    ['People', people.filter(u => u.status === 'Active').length, 'Active accounts', () => go('users'), Users],
    ['Paid sales', won.length, 'All time', () => go('sales?view=Paid'), TrendingUp],
    ['Active projects', projects.length, projects.filter(late).length + ' overdue', () => go('projects'), Folders],
    ['Pending payouts', money(all.pending), 'Eligible & unpaid', () => go('commissions'), Wallet],
  ]
  const openQueues = queues(db)
    .filter((q) => q[2].length)
    .sort((a, b) => b[2].length - a[2].length)
  const approvals = (
    <section className="acCard acPending">
      <div className="acLine">
        <h3>Needs attention · {count}</h3>
        <button className="acRow acMore" onClick={() => go('approvals')}>
          View all <ArrowRight />
        </button>
      </div>
      {!openQueues.length && <p>All caught up.</p>}
      {openQueues.map(([name, , rows]) => (
        <button
          className="acRow"
          key={name}
          onClick={() => go('approvals?queue=' + encodeURIComponent(name))}
        >
          {name}
          <span className="acTag">{rows.length}</span>
          <ChevronRight />
        </button>
      ))}
    </section>
  )
  return (
    <>
      <div className="acLine acIntro">
        <div>
          <h1>Business overview</h1>
          <p>
            {new Date(day() + 'T12:00').toLocaleDateString('en-IN', {
              weekday: 'long',
              day: 'numeric',
              month: 'long',
              year: 'numeric',
            })}{' '}
            · {a.settings.company}
          </p>
        </div>
        <div className="acActions">
          <select aria-label="Financial period" value={period} onChange={(e) => set(e.target.value)}>
            <option value="month">
              {new Date(day()).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })}
            </option>
            <option value="year">This year</option>
            <option value="all">All time</option>
          </select>
        </div>
      </div>
      <div className="acHero">
        <svg aria-hidden="true" preserveAspectRatio="none" viewBox="0 0 1100 200">
          {Array.from({ length: 29 }, (_, i) => (
            <path
              key={i}
              d={
                'M0 ' +
                (132 + i * 5) +
                ' C270 ' +
                (285 - i * 3) +
                ' 380 ' +
                (10 + i * 8) +
                ' 650 ' +
                (112 + i * 5) +
                ' S950 ' +
                (172 - i * 6) +
                ' 1110 ' +
                (5 + i * 4)
              }
            />
          ))}
        </svg>
        <div>
          <span>
            Paid sales ·{' '}
            {period === 'month' ? 'This month' : period === 'year' ? 'This year' : 'All time'}
          </span>
          <motion.strong key={period} initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
            {money(f.settled)}
          </motion.strong>
          {period === 'month' && (
            <small>
              {previous.settled
                ? (((f.settled - previous.settled) * 100) / previous.settled).toFixed(1) + '% vs last month'
                : 'No prior sales'}
            </small>
          )}
        </div>
        <div>
          Customer receipts<b>{money(f.receipts)}</b>
        </div>
        <div>
          Total outstanding<b>{money(all.outstanding)}</b>
        </div>
      </div>
      <div className="acKeyStats">
        <Stats items={cards} />
      </div>
      <div className="acPair">
        {approvals}
        <Chart db={db} />
      </div>
    </>
  )
}
