import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { motion } from 'motion/react'
import {
  Users,
  Building2,
  Contact,
  CodeXml,
  Store,
  TrendingUp,
  Inbox,
  Folders,
  CheckCircle,
  ArrowRight,
  ChevronRight,
  Wallet,
  Receipt,
  Percent,
  CircleDollarSign,
  ChartNoAxesCombined,
  Landmark,
} from 'lucide-react'
import { money, day } from '../distributor/data'
import { late, month } from '../developer/model'
import { financial, sum, approved, active, by, queues } from './model'
import { Stats, Info, List, RecordLink, useAdmin } from './ui'
import { Chart } from './Finance'

export function Approvals() {
  const { db, match, count } = useAdmin()
  const [params, change] = useSearchParams()
  const selected = params.get('queue') || ''
  const groups = queues(db)
  const { s } = db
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
          const filtered = rows.filter((r) => match(r, by(s.leads, r.lead)?.name))
          return filtered.length ? (
            <div key={name}>
              <h2>
                {name} · {filtered.length}
              </h2>
              <List
                rows={filtered}
                render={(r) => (
                  <Info
                    title={r.salon || r.name || by(s.leads, r.lead)?.name || r.reference || r.vendor}
                    sub={[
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
    page,
    count,
    view,
  } = useAdmin()
  const [period, set] = useState('month')
  const prefix = period === 'month' ? month() : period === 'year' ? day().slice(0, 4) : ''
  const f = financial(db, prefix),
    previous = financial(db, month(-1)),
    current = financial(db, month())
  const sales = s.deals.filter(approved)
  const num = (role) => people.filter((u) => u.role === role)
  const activeCount = (role) => num(role).filter((u) => u.status === 'Active').length
  const total = s.leads.length,
    won = new Set(sales.map((x) => x.lead)).size
  const projects = d.projects.filter(active),
    overdue = projects.filter(late)
  const business = [
    ['Total users', people.length, 'All roles', 'users', Users],
    ...['Distributor', 'Partner', 'Developer'].map((role, i) => [
      role + 's',
      num(role).length,
      activeCount(role) + ' active',
      role.toLowerCase() + 's',
      [Building2, Contact, CodeXml][i],
    ]),
    ['Salon leads', total, 'All territories', 'leads', Store],
    [
      'Conversion rate',
      ((100 * won) / Math.max(1, total)).toFixed(1) + '%',
      won + ' converted',
      'sales',
      TrendingUp,
    ],
    ['Pending approvals', count, 'Requires review', 'approvals', Inbox],
    ['Active projects', projects.length, overdue.length + ' overdue', 'projects', Folders],
    [
      'Completed projects',
      d.projects.length - projects.length - d.projects.filter((p) => p.status === 'Cancelled').length,
      'Approved deliveries',
      'projects',
      CheckCircle,
    ],
  ]
  const margin = (v) => (f.booked ? ((v / f.booked) * 100).toFixed(1) + '% margin' : 'No sales')
  const finance = [
    ['Total commissions', f.commissions, 'Accrued', 'commissions'],
    ['Developer fees', f.developers, 'Project delivery', 'commissions'],
    ['Pending payouts', f.pending, 'Eligible & unpaid', 'commissions'],
    ['Operating expenses', f.expenses, 'Approved expenses', 'expenses'],
    ['Gross profit', f.gross, margin(f.gross), 'reports'],
    ['Operating profit', f.profit, margin(f.profit), 'reports'],
  ]
  const leads = new Set(s.deals.map((r) => r.lead))
  const interested = s.leads.filter(
    (l) => leads.has(l.id) || ['Interested', 'Negotiation'].includes(l.status),
  )
  const contacted = s.leads.filter(
    (l) =>
      interested.includes(l) ||
      !['New', 'Qualified'].includes(l.status) ||
      s.meetings.some((m) => m.lead === l.id && m.status === 'Held'),
  )
  const funnel = [
    ['Total leads', total],
    ['Contacted', contacted.length],
    ['Interested', interested.length],
    ['Quotation', leads.size],
    ['Won', won],
  ]
  const revenue = (u) =>
    sum(
      sales.filter((x) =>
        u.role === 'Partner' ? x.partner === u.id : by(s.teams, x.team)?.distributor === u.id,
      ),
      (r) => r.price,
    )
  const activity = [
    ...a.logs.map((l) => ({ date: l.date, text: l.text })),
    ...s.history,
    ...d.projects.flatMap((p) => p.events.map((e) => ({ ...e, text: p.name + ' · ' + e.text }))),
  ]
    .sort((x, y) => y.date.localeCompare(x.date))
    .slice(0, 6)
  const tile = ([k, v, l, p, I]) => [k, v, l, () => go(p), I]
  const openQueues = queues(db)
    .filter((q) => q[2].length)
    .sort((a, b) => b[2].length - a[2].length)
  const approvals = (
    <section className="acCard acPending">
      <div className="acLine">
        <h3>Approval inbox</h3>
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
  const pipeline = (
    <section className="acCard">
      <h3>Sales conversion funnel</h3>
      {funnel.map(([label, n]) => (
        <div className="acStage" key={label}>
          <span>{label}</span>
          <div>
            <motion.i initial={false} animate={{ scaleX: n / Math.max(total, 1) }} />
          </div>
          <b>{n}</b>
        </div>
      ))}
      <p>{business[5][1]} of all salon leads converted</p>
    </section>
  )
  return (
    <>
      <div className="acLine acIntro">
        <div>
          <h1>{page === 'analytics' ? 'Business analytics' : 'Business overview'}</h1>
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
          <select aria-label="View as" value="" onChange={(e) => view(e.target.value)}>
            <option value="" disabled>
              View as…
            </option>
            {people
              .filter((u) => u.role !== 'Admin' && u.status === 'Active')
              .map((u) => (
                <option key={u.id} value={u.id}>
                  {u.role} · {u.name}
                </option>
              ))}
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
            Booked sales ·{' '}
            {period === 'month' ? 'This month' : period === 'year' ? 'This year' : 'All time'}
          </span>
          <motion.strong key={period} initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
            {money(f.booked)}
          </motion.strong>
          {period === 'month' && (
            <small>
              {previous.booked
                ? (((f.booked - previous.booked) * 100) / previous.booked).toFixed(1) + '% vs last month'
                : 'No prior sales'}
            </small>
          )}
        </div>
        <div>
          Customer receipts<b>{money(f.receipts)}</b>
        </div>
        <div>
          Outstanding balances<b>{money(f.outstanding)}</b>
        </div>
      </div>
      {page === 'overview' ? (
        <>
          <div className="acKeyStats">
            <Stats items={[business[0], business[4], business[5], business[7]].map(tile)} />
          </div>
        </>
      ) : (
        <Stats
          items={[
            ['This month', money(current.booked), 'Booked sales'],
            ['Previous month', money(previous.booked), 'Booked sales'],
            ['Year to date', money(financial(db, day().slice(0, 4)).booked), 'Booked sales'],
          ]}
        />
      )}
      <div className="acPair">
        <Chart db={db} />
        {page === 'overview' ? approvals : pipeline}
      </div>
      {page === 'overview' && (
        <>
          <h2>Business performance</h2>
          <Stats items={[1, 2, 3, 6, 8].map((i) => tile(business[i]))} />
          <h2>Financial performance</h2>
          <div className="acProfit">
            <Stats
              items={finance.map(([k, v, l, p], i) => [
                k,
                money(v),
                l,
                () => go(p),
                [Percent, Wallet, Landmark, Receipt, CircleDollarSign, ChartNoAxesCombined][i],
              ])}
            />
          </div>
        </>
      )}
      <div className="acPair">
        {page === 'overview' ? pipeline : approvals}
        <div className="acCard">
          <h3>Project delivery status</h3>
          {['On track', 'Submitted', 'Overdue', 'Completed', 'Cancelled'].map((k) => {
            const n = d.projects.filter((p) =>
              k === 'On track'
                ? active(p) && !late(p) && p.status !== 'Submitted'
                : k === 'Overdue'
                  ? late(p)
                  : p.status === k,
            ).length
            return (
              <div key={k}>
                <div className="acLine">
                  {k}
                  <b>{n}</b>
                </div>
                <progress aria-label={k} max={d.projects.length || 1} value={n} />
              </div>
            )
          })}
        </div>
      </div>
      <div className="acStats">
        {['Distributor', 'Partner', 'Developer'].map((role) => (
          <div key={role} className="acCard">
            <h3>{role} performance</h3>
            {num(role)
              .sort((x, y) =>
                role === 'Developer'
                  ? d.projects.filter((p) => p.developer === y.id && p.status === 'Completed').length -
                    d.projects.filter((p) => p.developer === x.id && p.status === 'Completed').length
                  : revenue(y) - revenue(x),
              )
              .slice(0, page === 'overview' ? 5 : 100)
              .map((u) => (
                <div className="acRow" key={u.id}>
                  {u.name}
                  <b>
                    {role === 'Developer'
                      ? d.projects.filter((p) => p.developer === u.id && p.status === 'Completed')
                          .length + ' delivered'
                      : money(revenue(u))}
                  </b>
                </div>
              ))}
          </div>
        ))}
      </div>
      <h2>Business controls</h2>
      <div className="acActions">
        {['finance', 'commissions', 'reports', 'cms', 'credentials', 'settings'].map((k) => (
          <RecordLink key={k} page={k}>
            {k === 'cms' ? 'Website CMS' : k[0].toUpperCase() + k.slice(1)}
            <ArrowRight />
          </RecordLink>
        ))}
      </div>
      <h2>Recent business activity</h2>
      <List rows={activity} render={(r) => <Info title={r.text} sub={r.date} />} />
    </>
  )
}
