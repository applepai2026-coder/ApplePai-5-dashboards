import { motion, animate, useReducedMotion } from 'motion/react'
import { useRef, useEffect, useId, useState } from 'react'
import { Users, Contact, Store, CalendarDays, ClipboardList, Clock3, Trophy, Wallet } from 'lucide-react'
import { day, dateText, money, overdue } from './data'
import { useDesk, List, total, Tag, active } from './Workspace'

function curve(points) {
  return points
    .map(([x, y], i) => {
      if (!i) return 'M' + x + ',' + y
      const [px, py] = points[i - 1],
        mid = (x + px) / 2
      return ' C' + mid + ',' + py + ' ' + mid + ',' + y + ' ' + x + ',' + y
    })
    .join('')
}

function Amount({ value, currency }) {
  const ref = useRef(null),
    reduce = useReducedMotion()
  const last = useRef(0)
  useEffect(() => {
    const run = animate(last.current, value, {
      duration: reduce ? 0 : 0.45,
      ease: 'easeOut',
      onUpdate: (n) => {
        last.current = n
        if (ref.current) ref.current.textContent = currency ? money(Math.round(n)) : Math.round(n)
      },
    })
    return () => run.stop()
  }, [value, currency, reduce])
  return <b ref={ref} aria-label={String(currency ? money(value) : value)} />
}

function Spark({ rows, from, to, currency }) {
  const start = Date.parse(from),
    duration = Date.parse(to) - start + 86400000
  const bins = Array(8).fill(0)
  for (const row of rows) {
    const i = Math.floor((8 * (Date.parse(row.created) - start)) / duration)
    if (i >= 0 && i < 8) bins[i] += currency ? row.eligible : 1
  }
  const peak = Math.max(1, ...bins)
  const path = curve(bins.map((n, i) => [i * 12, 30 - (26 * n) / peak]))
  const id = useId()
  return (
    <svg className="spark" viewBox="-1 0 86 36" aria-hidden="true">
      <defs>
        <linearGradient id={id} x2="0" y2="1">
          <stop stopColor="currentColor" stopOpacity=".24" />
          <stop offset="1" stopColor="currentColor" stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={path + ' V36 H0Z'} fill={'url(#' + id + ')'} />
      <path d={path} stroke="currentColor" strokeWidth="2" fill="none" strokeLinecap="round" />
    </svg>
  )
}
export function Chart({ earnings = false }) {
  const { data, from, to } = useDesk()
  const gradient = useId()
  const [hover, highlight] = useState(null)
  const [mode, set] = useState('Weekly')
  const monthly = mode === 'Monthly' || earnings
  const buckets = []
  const start = new Date((from || day(-90)) + 'T12:00')
  const end = new Date(to + 'T12:00')
  const step = monthly ? 1 : Math.max(1, Math.ceil((end - start) / 86400000 / 10 / 7)) * 7
  if (monthly) start.setDate(1)
  for (let cursor = start; cursor <= end;) {
    const date = cursor.toLocaleDateString('sv-SE')
    const label = cursor.toLocaleDateString(
      'en-IN',
      monthly ? { month: 'short' } : { day: 'numeric', month: 'short' },
    )
    if (monthly) cursor.setMonth(cursor.getMonth() + 1)
    else cursor.setDate(cursor.getDate() + step)
    const next = cursor.toLocaleDateString('sv-SE')
    const within = (r) => r.created >= date && r.created < next
    const rows = data.payments.filter(within)
    buckets.push({
      label,
      a: earnings ? total(rows, 'eligible') : data.leads.filter(within).length,
      b: earnings
        ? total(rows, 'paid')
        : data.deals.filter((d) => within(d) && d.status === 'Approved').length,
    })
  }
  const values = buckets.slice(-12)
  const max = 4 * Math.ceil(Math.max(1, ...values.map((v) => Math.max(v.a, v.b))) / 4)
  const x = (i) => (values.length === 1 ? 260 : 16 + (i * 488) / (values.length - 1))
  const y = (n) => 157 - (139 * n) / max
  const lines = (key) => curve(values.map((v, i) => [x(i), y(v[key])]))
  const names = earnings ? ['Earned', 'Paid on these sales'] : ['Salon leads', 'Conversions']
  return (
    <div className="dCard chart">
      <div className="dFlex">
        <h3>{earnings ? 'Monthly earnings' : 'Sales performance'}</h3>
        {!earnings && (
          <select aria-label="Chart interval" value={mode} onChange={(e) => set(e.target.value)}>
            <option>Weekly</option>
            <option>Monthly</option>
          </select>
        )}
      </div>
      <div className="legend">
        <span>{names[0]}</span>
        <span>{names[1]}</span>
      </div>
      <svg
        viewBox="-48 0 580 193"
        width="100%"
        role="group"
        onPointerLeave={() => highlight(null)}
        aria-label={names.join(' and ')}
      >
        <defs>
          <linearGradient id={gradient} x2="0" y2="1">
            <stop stopColor="#9469ed" stopOpacity=".35" />
            <stop offset="1" stopColor="#9469ed" stopOpacity=".04" />
          </linearGradient>
        </defs>
        {[0, 0.25, 0.5, 0.75, 1].map((n) => (
          <g key={n}>
            <line
              x1="10"
              x2="510"
              y1={y(n * max)}
              y2={y(n * max)}
              stroke="var(--edge)"
              strokeDasharray="4 4"
            />
            <text x="0" textAnchor="end" y={y(n * max) + 4}>
              {Number((n * max).toFixed(2))}
            </text>
          </g>
        ))}
        {!!values.length && (
          <path d={lines('a') + ' V157 H' + x(0) + 'Z'} fill={'url(#' + gradient + ')'} />
        )}
        {['a', 'b'].map((k, j) => (
          <g key={k} color={j ? '#0db59c' : 'var(--accent)'}>
            <motion.path
              initial={false}
              animate={{ d: lines(k) }}
              key={values.length}
              d={lines(k)}
              stroke="currentColor"
              strokeWidth="3"
              strokeLinejoin="round"
              fill="none"
            />
            {values.map((v, i) => (
              <circle
                key={i}
                cx={x(i)}
                cy={y(v[k])}
                r={hover === i ? 6 : 4}
                stroke="var(--surface)"
                strokeWidth="2"
                fill="currentColor"
              >
                <title>
                  {v.label} · {names[j]} {v[k]}
                </title>
              </circle>
            ))}
          </g>
        ))}
        {values.map((v, i) => (
          <text key={i} x={x(i)} y="184" textAnchor="middle">
            {v.label}
          </text>
        ))}
        {values.map((v, i) => {
          const width = values.length > 1 ? 488 / (values.length - 1) : 488
          const left = Math.max(6, x(i) - width / 2)
          return (
            <rect
              key={i}
              x={left}
              y="0"
              width={Math.min(515, x(i) + width / 2) - left}
              height="162"
              fill="transparent"
              tabIndex={0}
              aria-label={v.label + ', ' + names[0] + ' ' + v.a + ', ' + names[1] + ' ' + v.b}
              onPointerEnter={() => highlight(i)}
              onFocus={() => highlight(i)}
              onBlur={() => highlight(null)}
            />
          )
        })}
        {values[hover] && (
          <g
            pointerEvents="none"
            transform={'translate(' + Math.min(304, Math.max(5, x(hover) - 105)) + ',6)'}
          >
            <rect width="212" height="76" rx="14" fill="var(--ink)" />
            {[
              values[hover].label,
              ...names.map(
                (label, i) =>
                  label +
                  '   ' +
                  (earnings ? money(values[hover][i ? 'b' : 'a']) : values[hover][i ? 'b' : 'a']),
              ),
            ].map((t, i) => (
              <text key={i} x="13" y={21 + i * 20} fill="var(--bg)" fontSize="14">
                {t}
              </text>
            ))}
          </g>
        )}
      </svg>
    </div>
  )
}

function Breakdown({ title, rows, field }) {
  const groups = [...new Set(rows.map((r) => r[field]).filter(Boolean))]
  return (
    <div className="dCard">
      <h3>{title}</h3>
      {groups.map((value) => {
        const n = rows.filter((r) => r[field] === value).length
        return (
          <div className="barRow" key={value}>
            {value}
            <progress max={rows.length} value={n} />
            {n}
          </div>
        )
      })}
      {!groups.length && <p>No records in this period</p>}
    </div>
  )
}

export default function Overview() {
  const { from, to, data, go, stats, show, name } = useDesk()
  const { teams, partners, leads, tasks, deals, meetings, payments } = data
  const won = deals.filter((d) => d.status === 'Approved')
  const cards = [
    ['Total teams', teams.length, Users, 'Teams'],
    [
      'Active partners',
      partners.filter((p) => p.status === 'Active').length,
      Contact,
      'Partners',
      'Active',
    ],
    ['Salon leads', leads.length, Store, 'Salon leads'],
    ['Assigned tasks', tasks.filter(active).length, ClipboardList, 'Assignments', 'Open'],
    ['Overdue tasks', tasks.filter(overdue).length, Clock3, 'Assignments', 'Overdue'],
    ['Meetings arranged', meetings.length, CalendarDays, 'Meetings'],
    ['Conversions', won.length, Trophy, 'Conversions', 'Approved'],
    ['Commission earned', total(payments, 'eligible'), Wallet, 'Earnings'],
  ]
  const funnel = [
    ['Leads', leads.length],
    ['Qualified', leads.filter((l) => l.status !== 'New').length],
    ['Meetings', leads.filter((l) => meetings.some((m) => m.lead === l.id)).length],
    ['Requested', leads.filter((l) => deals.some((d) => d.lead === l.id)).length],
    ['Won', leads.filter((l) => won.some((d) => d.lead === l.id)).length],
  ]
  const upcoming = meetings
    .filter((m) => m.date >= day() && ['Confirmed', 'Proposed'].includes(m.status))
    .sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time))
  return (
    <>
      <div className="metrics">
        {cards.map(([title, value, Icon, page, filter], i) => (
          <button key={title} className="dCard metric" onClick={() => go(page, filter)}>
            <i>
              <Icon size={20} />
            </i>
            <span>{title}</span>
            <Amount value={value} currency={i === 7} />
            {i > 1 && (
              <Spark
                from={from}
                to={to}
                rows={
                  [
                    null,
                    null,
                    leads,
                    tasks.filter(active),
                    tasks.filter(overdue),
                    meetings,
                    won,
                    payments,
                  ][i]
                }
                currency={i === 7}
              />
            )}
          </button>
        ))}
      </div>
      <div className="dColumns">
        <Chart />
        <div className="dCard funnel">
          <h3>Lead conversion funnel</h3>
          {funnel.map(([label, n], i) => (
            <section key={label}>
              <span>{label}</span>
              <i>
                <motion.b initial={false} animate={{ scaleX: n / (leads.length || 1) }} />
              </i>
              <strong>{n}</strong>
            </section>
          ))}
          <p>
            <strong>{((100 * funnel[4][1]) / (leads.length || 1)).toFixed(1)}%</strong> of selected leads
            won
          </p>
        </div>
        <div className="dCard">
          <h3>Team leaderboard</h3>
          {[...teams]
            .sort((a, b) => stats(b.id).wins - stats(a.id).wins)
            .map((t, i) => (
              <button className="rank" key={t.id} onClick={() => show('teams', t)}>
                <span>0{i + 1}</span>
                <b>{t.name}</b>
                <Tag>{stats(t.id).wins} sales</Tag>
              </button>
            ))}
        </div>
        <div className="dCard">
          <h3>Upcoming meetings</h3>
          {upcoming.slice(0, 4).map((m) => (
            <button className="rank" key={m.id} onClick={() => show('meetings', m)}>
              <b>
                {name(m.lead)}
                <small>
                  {m.type} · {dateText(m.date)}
                </small>
              </b>
              <Tag>{m.time}</Tag>
            </button>
          ))}
          {!upcoming.length && <p>No upcoming meetings</p>}
        </div>
      </div>
      <div className="dCard">
        <div className="dFlex">
          <h3>Recent salon leads</h3>
          <button className="dLink" onClick={() => go('Salon leads')}>
            View all →
          </button>
        </div>
        <List type="leads" rows={leads.slice(0, 4)} />
      </div>
      <div className="dColumns">
        <Breakdown title="Lead sources" rows={leads} field="source" />
        <Breakdown title="Meeting outcomes" rows={meetings} field="outcome" />
      </div>
      <div className="dCard">
        <h3>Partner productivity</h3>
        <List type="partners" rows={partners.filter((p) => p.status === 'Active')} />
      </div>
      <Chart earnings />
    </>
  )
}
