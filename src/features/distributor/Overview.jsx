import { needsTransfer } from './sales'
import { successful } from '../business'
import { motion, animate, useReducedMotion } from 'motion/react'
import { useRef, useEffect, useId, useState } from 'react'
import { Store, ClipboardList, Trophy, Wallet } from 'lucide-react'
import { day, dateText, money, overdue } from './data'
import { useDesk, total, Tag, active } from './Workspace'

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
    const i = Math.floor((8 * (Date.parse(row.earnedAt || row.paidAt || row.created) - start)) / duration)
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
function Chart() {
  const { data } = useDesk()
  const gradient = useId()
  const [hover, highlight] = useState(null)
  const values = Array.from({ length: 12 }, (_, i) => {
    const date = day(-83 + i * 7)
    const next = day(-76 + i * 7)
    return {
      label: new Date(date + 'T12:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }),
      a: data.leads.filter(l => l.created >= date && l.created < next).length,
      b: data.deals.filter(d => successful(d) && d.paidAt >= date && d.paidAt < next).length,
    }
  })
  const max = 4 * Math.ceil(Math.max(1, ...values.map((v) => Math.max(v.a, v.b))) / 4)
  const x = (i) => (values.length === 1 ? 260 : 16 + (i * 488) / (values.length - 1))
  const y = (n) => 157 - (139 * n) / max
  const lines = (key) => curve(values.map((v, i) => [x(i), y(v[key])]))
  const names = ['Salon leads', 'Paid sales']
  return (
    <div className="dCard chart">
      <div className="dFlex">
        <h3>Sales performance</h3>
        <small>Last 12 weeks</small>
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
            {i % 2 === 0 ? v.label : ''}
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
                  values[hover][i ? 'b' : 'a'],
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

export default function Overview() {
  const { data, go, show, name } = useDesk()
  const { leads, tasks, deals, meetings, payments } = data
  const open = tasks.filter(active)
  const late = open.filter(overdue).sort((a, b) => a.date.localeCompare(b.date))
  const won = deals.filter(successful)
  const cards = [
    ['Salon leads', leads, Store, 'Salon leads'],
    ['Open tasks', open, ClipboardList, 'Assignments', 'Open'],
    ['Paid sales', won, Trophy, 'Conversions', 'Paid'],
    ['Your commission', payments, Wallet, 'Earnings'],
  ]
  const upcoming = meetings
    .filter(m => m.date >= day() && ['Confirmed', 'Proposed'].includes(m.status))
    .sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time))
  const transfers = payments.filter(needsTransfer)
  return (
    <>
      <div className="metrics">
        {cards.map(([title, rows, Icon, page, filter]) => (
          <button key={title} className="dCard metric" onClick={() => go(page, filter)}>
            <i><Icon size={20} /></i>
            <span>{title}</span>
            <Amount value={rows === payments ? total(rows, 'eligible') : rows.length} currency={rows === payments} />
            <Spark rows={rows} from={day(-83)} to={day()} currency={rows === payments} />
          </button>
        ))}
      </div>
      <div className="dColumns">
        <div className="dCard">
          <h3>Needs attention</h3>
          {transfers.length > 0 && (
            <button className="rank" onClick={() => go('Earnings')}>
              <b>Partner transfers<small>Record payments to your partners</small></b>
              <Tag>{money(transfers.reduce((n, r) => n + r.partnerFunded - r.partnerPaid, 0))}</Tag>
            </button>
          )}
          {late.slice(0, 3).map(t => (
            <button className="rank" key={t.id} onClick={() => show('tasks', t)}>
              <b>{name(t.lead)}<small>{name(t.partner)} · Due {dateText(t.date)}</small></b>
              <Tag>Overdue</Tag>
            </button>
          ))}
          {late.length > 0 && <button className="dLink" onClick={() => go('Assignments', 'Overdue')}>All overdue assignments · {late.length}</button>}
          {!late.length && !transfers.length && <p>No overdue tasks or partner transfers due.</p>}
        </div>
        <div className="dCard">
          <h3>Upcoming meetings</h3>
          {upcoming.slice(0, 3).map(m => (
            <button className="rank" key={m.id} onClick={() => show('meetings', m)}>
              <b>{name(m.lead)}<small>{name(m.partner)} · {m.type}</small></b>
              <span>{dateText(m.date)}<small>{m.time}</small></span>
            </button>
          ))}
          {!upcoming.length && <p>No meetings scheduled.</p>}
          <button className="dLink" onClick={() => go('Meetings')}>All meetings</button>
        </div>
      </div>
      <Chart />
    </>
  )
}
