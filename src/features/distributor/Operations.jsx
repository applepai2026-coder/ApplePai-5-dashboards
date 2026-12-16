import { Segmented } from '../../components/Controls'
import { motion, useDragControls } from 'motion/react'
import { GripVertical, Wallet } from 'lucide-react'
import { useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { states, day, overdue, money, stages, sources } from './data'
import { useDesk, List, Tag, total, active, statusOf } from './Workspace'
import { Chart } from './Overview'

function TaskTile({ t, highlight, move }) {
  const { name, show } = useDesk()
  const controls = useDragControls()
  function lane(e) {
    const el = document.elementsFromPoint(e.clientX, e.clientY).find((node) => node.dataset.lane)
    return el?.dataset.lane || t.status
  }
  return (
    <motion.div
      layoutId={'task-' + t.id}
      className="taskTile"
      drag={active(t)}
      dragListener={false}
      dragControls={controls}
      dragSnapToOrigin
      dragMomentum={false}
      whileDrag={{ scale: 1.025, zIndex: 3, boxShadow: '0 12px 32px #21174236' }}
      onDrag={(e) => highlight(lane(e))}
      onDragEnd={(e) => move(t, e.type === 'pointercancel' ? t.status : lane(e))}
    >
      <button
        onClick={() => show('tasks', t)}
        onPointerDown={(e) => {
          if (active(t) && e.pointerType === 'mouse') controls.start(e)
        }}
      >
        <Tag>{t.priority}</Tag>
        <strong>{name(t.lead)}</strong>
        {name(t.partner)}
        <small className={overdue(t) ? 'dError' : ''}>
          {overdue(t) ? 'Overdue · ' : ''}
          {t.date}
        </small>
      </button>
      {active(t) && (
        <>
          <i aria-hidden="true" onPointerDown={(e) => controls.start(e)}>
            <GripVertical size={18} />
          </i>
          <select aria-label={'Move ' + name(t.lead)} value="" onChange={(e) => move(t, e.target.value)}>
            <option disabled value="">
              Move to…
            </option>
            {[...states.slice(states.indexOf(t.status) + 1), 'Cancelled'].map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </>
      )}
    </motion.div>
  )
}
function Board({ rows }) {
  const { show, commit } = useDesk()
  const [target, highlight] = useState('')
  function move(task, status) {
    highlight('')
    if (!task || !active(task) || task.status === status) return
    if (status !== 'Cancelled' && states.indexOf(status) < states.indexOf(task.status)) return
    if (status === 'Cancelled') show('tasks', { ...task, status, reason: '' }, true)
    else commit('tasks', { ...task, status, reason: 'Board update' })
  }
  return (
    <div className="board">
      {[...states, 'Cancelled'].map((status) => {
        const items = rows.filter((t) => t.status === status)
        return (
          <div
            key={status}
            data-lane={status}
            className={'lane ' + (target === status ? 'dropTarget' : '')}
          >
            <b>
              {status} · {items.length}
            </b>
            {items.map((t) => (
              <TaskTile key={t.id} t={t} move={move} highlight={highlight} />
            ))}
          </div>
        )
      })}
    </div>
  )
}

function Calendar({ rows }) {
  const [month, setMonth] = useState(day().slice(0, 7))
  const [selected, pick] = useState('')
  const first = new Date(month + '-01T12:00')
  const count = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate()
  function shift(n) {
    first.setMonth(first.getMonth() + n)
    setMonth(first.toLocaleDateString('sv-SE').slice(0, 7))
    pick('')
  }
  return (
    <>
      <div className="dFlex">
        <button className="dIcon" aria-label="Previous month" onClick={() => shift(-1)}>
          <ChevronLeft />
        </button>
        <b>{first.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })}</b>
        <button className="dIcon" aria-label="Next month" onClick={() => shift(1)}>
          <ChevronRight />
        </button>
      </div>
      <div className="calendar">
        {'Sun Mon Tue Wed Thu Fri Sat'.split(' ').map((d) => (
          <b key={d}>{d}</b>
        ))}
        {Array.from({ length: count }, (_, i) => {
          const date = month + '-' + String(i + 1).padStart(2, '0')
          const n = rows.filter((r) => r.date === date).length
          return (
            <button
              key={date}
              style={i === 0 ? { gridColumnStart: first.getDay() + 1 } : undefined}
              aria-current={day() === date ? 'date' : undefined}
              aria-label={date + ', ' + n + ' meetings'}
              aria-pressed={selected === date}
              onClick={() => pick(selected === date ? '' : date)}
            >
              {i + 1}
              {n > 0 && <b>{n}</b>}
            </button>
          )
        })}
      </div>
      <List
        type="meetings"
        rows={rows.filter((r) => (selected ? r.date === selected : r.date.startsWith(month)))}
      />
    </>
  )
}

function Earnings({ rows }) {
  const eligible = total(rows, 'eligible')
  const paid = total(rows, 'paid')
  return (
    <>
      <div className="dWallet">
        <div>
          <Wallet size={22} />
          Commission earned
        </div>
        <strong>{money(eligible)}</strong>
        <progress aria-label="Received commission" max={eligible || 1} value={paid} />
        <div>
          {money(paid)} received · {money(eligible - paid)} pending
        </div>
      </div>
      <div className="metrics">
        {[
          ['Approved allocation', total(rows, 'amount')],
          ['Earned / eligible', eligible],
          ['Pending payout', eligible - paid],
          ['Received', paid],
        ].map(([title, value]) => (
          <div className="dCard metric" key={title}>
            <span>
              {title}
              <b>{money(value)}</b>
            </span>
          </div>
        ))}
      </div>
      <Chart earnings />
      <div className="dCard">
        <h3>Team payout summary</h3>
        {[...new Set(rows.map((p) => p.team))].map((team) => (
          <TeamSummary key={team} team={team} rows={rows.filter((r) => r.team === team)} />
        ))}
      </div>
    </>
  )
}
function TeamSummary({ team, rows }) {
  const { name } = useDesk()
  return (
    <div className="rank">
      <b>{name(team)}</b>Partner payouts · {money(total(rows, 'partnerPaid'))} of{' '}
      {money(total(rows, 'partnerAmount'))}
    </div>
  )
}

export default function Operations({ type, initial }) {
  const { data, name, go, show } = useDesk()
  const [filter, setFilter] = useState(initial || '')
  const [query, search] = useState('')
  const [source, setSource] = useState('')
  const [min, setMin] = useState('')
  const [view, setView] = useState(type === 'tasks' ? 'Board' : type === 'teams' ? 'Grid' : 'List')
  const directory = ['Grid', 'List']
  const modes = {
    teams: directory,
    partners: directory,
    leads: directory,
    tasks: ['Board', 'List'],
    meetings: ['List', 'Calendar'],
  }
  const options = {
    leads: stages,
    partners: ['Active', 'Pending', 'Inactive'],
    tasks: ['Open', 'Overdue', ...states, 'Cancelled'],
    meetings: ['Upcoming', 'Demo request', 'Proposed', 'Confirmed', 'Held', 'No show', 'Cancelled'],
    deals: ['Pending', 'Approved', 'Rejected'],
    payments: ['Paid', 'Partly paid', 'Eligible'],
  }
  function matches(r) {
    if (!filter) return true
    if (filter === 'Overdue') return overdue(r)
    if (filter === 'Open') return active(r)
    if (filter === 'Upcoming') return r.date >= day() && ['Proposed', 'Confirmed'].includes(r.status)
    if (filter === 'Demo request') return r.type === filter
    return (type === 'payments' ? statusOf(r) : r.status) === filter
  }
  const rows = data[type].filter(
    (r) =>
      matches(r) &&
      (!source || r.source === source) &&
      (!min || Number(r.branches) >= Number(min)) &&
      [...Object.values(r), name(r.lead), name(r.partner), name(r.team)]
        .join(' ')
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
  )
  if (type === 'meetings') rows.sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time))
  return (
    <>
      {type === 'payments' && <Earnings rows={data.payments} />}
      {type === 'deals' && (
        <div className="dCard">
          <h3>Sales pipeline</h3>
          <div className="dPipeline">
            {stages.map((s) => (
              <button key={s} className="dBtn" onClick={() => go('Salon leads', s)}>
                {s}
                <strong>{data.leads.filter((l) => l.status === s).length}</strong>
              </button>
            ))}
          </div>
          <p>Admin reviews conversion requests. Open a request to see its decision and quotation.</p>
        </div>
      )}
      <div className="dCard">
        {type === 'payments' && <h3>Commission statement · by earning date</h3>}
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
          {type === 'leads' && (
            <>
              <select aria-label="Source" value={source} onChange={(e) => setSource(e.target.value)}>
                <option value="">All sources</option>
                {sources.map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
              <input
                type="number"
                min="1"
                aria-label="Minimum branches"
                placeholder="Min. branches"
                value={min}
                onChange={(e) => setMin(e.target.value)}
              />
            </>
          )}
          {modes[type] && (
            <Segmented values={modes[type]} value={view} change={setView} label="Display records" />
          )}
        </div>
        {view === 'Board' ? (
          <Board rows={rows} />
        ) : view === 'Calendar' ? (
          <Calendar rows={rows} />
        ) : (
          <div className={view === 'Grid' ? 'recordGrid' : 'recordList'}>
            <List type={type} rows={rows} />
          </div>
        )}
      </div>
      {type === 'meetings' && (
        <div className="dCard">
          <h3>Visit reports and partner updates</h3>
          {data.meetings
            .filter((m) => m.status === 'Held')
            .map((m) => (
              <button key={m.id} className="rank" onClick={() => show('meetings', m)}>
                <b>
                  {name(m.lead)}
                  <small>
                    {name(m.partner)} · {m.notes}
                  </small>
                </b>
                <Tag>{m.outcome}</Tag>
              </button>
            ))}
        </div>
      )}
      {type === 'payments' && (
        <div className="dCard">
          <h3>Transaction history</h3>
          {data.payments
            .filter((r) => r.paid)
            .map((r) => (
              <button key={r.id} className="rank" onClick={() => show('payments', r)}>
                <b>
                  {r.reference}
                  <small>
                    {r.paidAt} · {name(r.lead)}
                  </small>
                </b>
                {money(r.paid)}
              </button>
            ))}
        </div>
      )}
    </>
  )
}
