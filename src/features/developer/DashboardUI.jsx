import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { motion, animate, useReducedMotion } from 'motion/react'
import { ArrowUpRight, ChevronRight, CircleAlert, Clock3, Inbox, Wallet, Check } from 'lucide-react'
import { day, money, dateText } from '../distributor/data'
import { late, progress, working, statuses } from './model'
import { path, projectOrder } from './model'

export function Counter({ value, currency = false }) {
  const ref = useRef(null),
    previous = useRef(0),
    reduce = useReducedMotion()
  const format = (n) => (currency ? money(Math.round(n)) : String(Math.round(n)))
  useEffect(() => {
    const run = animate(previous.current, value, {
      duration: reduce ? 0 : 0.45,
      ease: 'easeOut',
      onUpdate: (n) => {
        previous.current = n
        if (ref.current) ref.current.textContent = format(n)
      },
    })
    return () => run.stop()
  }, [value, currency, reduce])
  return (
    <strong ref={ref} aria-label={format(value)}>
      {format(value)}
    </strong>
  )
}

const segments = [
  ['New projects', statuses[0], '#d9cbff'],
  ['In progress', 'Active', '#76e6d1'],
  ['Submitted', 'Submitted', '#ffcc8c'],
  ['Completed', 'Completed', '#ffffff'],
  ['Cancelled', 'Cancelled', '#aa98dc'],
]
export function OverviewStats({ projects, monthly, deadlines, visit, slide, slideTo, earningsCard }) {
  const [hover, focus] = useState(null)
  let offset = 0
  const parts = segments.map(([label, status, color]) => {
    const count = projects.filter((p) => (status === 'Active' ? working(p) : p.status === status)).length
    const length = (count * 100) / (projects.length || 1)
    const part = { label, status, color, count, length, offset }
    offset += length
    return part
  })
  const due = deadlines.filter((s) => s.due === day()).length
  const metrics = [
    ['New assignments', Inbox, parts[0].count, 'Awaiting acceptance', () => visit('projects', statuses[0])],
    [
      'Overdue projects',
      CircleAlert,
      projects.filter(late).length,
      'Past delivery date',
      () => visit('projects', 'Overdue'),
    ],
    ['My milestones', Clock3, deadlines.length, due + ' due today', () => visit('deadlines')],
    ['Earnings', Wallet, monthly, 'Approved in period', () => visit('earnings')],
  ]
  return (
    <section className="dvSummary">
      <div className="pjDeck">
      <div className="pjSlides" id="developer-slides" onScroll={e=>slideTo(Math.round(e.currentTarget.scrollLeft/e.currentTarget.clientWidth))}>
      <div className="dvHero">
        <div className="dvLine">
          <h2>Project overview</h2>
          <button onClick={() => visit('projects')}>
            All projects <ArrowUpRight />
          </button>
        </div>
        <div className="dvBreakdown">
          <button
            className="dvDonut"
            aria-label={'Assigned projects ' + projects.length}
            onClick={() => visit('projects')}
          >
            <svg viewBox="0 0 120 120" aria-hidden="true">
              <circle cx="60" cy="60" r="51" stroke="#ffffff20" />
              {parts.map(
                ({ status, color, offset, length }, i) =>
                  length > 0 && (
                    <motion.circle
                      key={status}
                      cx="60"
                      cy="60"
                      r="51"
                      pathLength="100"
                      stroke={color}
                      strokeDashoffset={-offset}
                      initial={false}
                      animate={{
                        strokeDasharray: Math.max(0.12, length - Math.min(1.1, length * 0.2)) + ' 100',
                        opacity: hover === null || hover === i ? 1 : 0.34,
                      }}
                    />
                  ),
              )}
            </svg>
            <Counter value={parts[hover]?.count ?? projects.length} />
            <span>{parts[hover]?.label || 'Assigned'}</span>
          </button>
          <div className="dvLegend">
            {parts.map(({ label, status, color, count }, i) => (
              <button
                key={label}
                onPointerEnter={() => focus(i)}
                onPointerLeave={() => focus(null)}
                onFocus={() => focus(i)}
                onBlur={() => focus(null)}
                onClick={() => visit('projects', status)}
              >
                <i style={{ background: color }} />
                {label}
                <b>{count}</b>
              </button>
            ))}
          </div>
        </div>
      </div>
      <div className="pjFees">{earningsCard}<small>By delivery approval date</small></div>
      </div>
      <div className="pjSwitcher">{['Projects','Earnings'].map((label,i)=><button key={label} aria-pressed={slide===i} onClick={e=>{
        const el=e.currentTarget.parentElement.previousElementSibling
        el.scrollTo({left:el.clientWidth*i,behavior:matchMedia('(prefers-reduced-motion:reduce)').matches?'instant':'smooth'})
      }}>{label}</button>)}</div>
      </div>
      <div className="dvMetrics">
        {metrics.map(([label, Icon, value, hint, action], i) => (
          <button key={label} className="dvBox" onClick={action}>
            <span>
              <Icon />
              {label}
            </span>
            <Counter value={value} currency={i === 3} />
            <small>{hint}</small>
          </button>
        ))}
      </div>
    </section>
  )
}

export function Emblem({ p }) {
  return (
    <span className="dvEmblem" aria-hidden="true" data-tint={p.name.charCodeAt(0) % 4}>
      {p.name
        .replace(/ CRM$/, '')
        .split(/[ -]/)
        .map((s) => s[0])
        .slice(0, 2)
        .join('')
        .toUpperCase()}
    </span>
  )
}
export function Due({ due }) {
  const n = Math.round((Date.parse(due) - Date.parse(day())) / 86400000)
  return (
    <small className={n < 0 ? 'dvRed' : ''}>
      {n < 0
        ? -n + 'd overdue'
        : n === 0
          ? 'Due today'
          : n === 1
            ? 'Tomorrow'
            : n < 365
              ? 'In ' + n + ' days'
              : dateText(due)}
    </small>
  )
}
export function NextSteps({ projects }) {
  const rows = projects.filter(working).sort(projectOrder).slice(0, 4)
  return (
    <div className="dvBox dvNext">
      {rows.length === 0 && <p>No projects in progress.</p>}
      {rows.map((p) => {
        const blockers = p.blockers.filter((b) => !b.closed).length
        const next = p.steps.find(s => !s.done && s.owner === 'You') || p.steps.find(s => !s.done)
        return (
          <Link
            key={p.id}
            to={path(p, next || blockers ? 'Milestones' : 'Submission')}
            className="dvNextRow dvRule"
          >
            <Emblem p={p} />
            <div>
              <b>{p.name}</b>
              <p>{blockers ? blockers + ' open blockers' : p.status === 'Revision requested' ? 'Revision requested' : next?.title || 'Ready for submission'}</p>
            </div>
            <div>
              <b>{progress(p)}%</b>
              <progress aria-label={p.name} max="100" value={progress(p)} />
            </div>
            <ChevronRight />
          </Link>
        )
      })}
    </div>
  )
}

export function CalendarStamp({ date }) {
  const d = new Date(date + 'T12:00')
  return (
    <time dateTime={date} aria-label={dateText(date)} className="dvStamp">
      {d.toLocaleDateString('en-IN', { month: 'short' })}
      <b>{d.getDate()}</b>
    </time>
  )
}
export function Readiness({ p }) {
  const issues = p.blockers.filter((b) => !b.closed).length
  const items = [
    ['Milestones', progress(p) === 100, progress(p) + '% complete'],
    ['Blockers', !issues, issues ? issues + ' unresolved' : 'All clear'],
    [
      'Submission',
      p.deliveries.length > 0,
      p.status === 'Submitted'
        ? 'In review'
        : p.status === 'Completed'
          ? 'Approved'
          : p.status === 'Revision requested'
            ? 'Revision requested'
            : 'Not submitted',
    ],
  ]
  return (
    <div className="dvReady">
      {items.map(([name, done, text]) => (
        <div key={name}>
          <span className={done ? 'dvChecked' : ''}>{done ? <Check /> : <Clock3 />}</span>
          <div>
            <b>{name}</b>
            <small>{text}</small>
          </div>
        </div>
      ))}
    </div>
  )
}
