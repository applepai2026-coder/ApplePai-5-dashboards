import { useEffect, useRef, useState } from 'react'
import { motion, animate, useReducedMotion } from 'motion/react'
import { ArrowUpRight, Clock3, Check } from 'lucide-react'
import { money } from '../distributor/data'
import { progress, working, statuses } from './model'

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
  ['Pending', 'Pending', '#ffb9dc'],
  ['Paid', 'Paid', '#ffffff'],
  ['Cancelled', 'Cancelled', '#aa98dc'],
]
export function OverviewStats({ projects, visit, slide, slideTo, earningsCard }) {
  const [hover, focus] = useState(null)
  let offset = 0
  const parts = segments.map(([label, status, color]) => {
    const count = projects.filter((p) => (status === 'Active' ? working(p) : p.status === 'Completed' ? status === (p.payment === 'Received' ? 'Paid' : 'Pending') : p.status === status)).length
    const length = (count * 100) / (projects.length || 1)
    const part = { label, status, color, count, length, offset }
    offset += length
    return part
  })
  const rail = useRef(null)
  const reduced = useReducedMotion()
  const [paused, pause] = useState(false)
  const [busy, hold] = useState(false)
  function move(index) {
    const el = rail.current
    el.scrollTo({left:index*el.clientWidth, behavior:reduced?'instant':'smooth'})
  }
  useEffect(() => {
    if (paused || reduced || busy) return
    const timer = setInterval(() => {
      const el = rail.current
      if (!document.hidden && el.clientWidth && !el.contains(document.activeElement))
        move((Math.round(el.scrollLeft / el.clientWidth)+1)%3)
    },5000)
    return () => clearInterval(timer)
  },[paused,reduced,busy])
  return (
    <section className="dvSummary" aria-label="Developer highlights">
      <div className="pjDeck">
      <div className="pjSlides" ref={rail} onPointerDown={()=>hold(true)} onPointerUp={()=>hold(false)} onPointerCancel={()=>hold(false)} onPointerLeave={()=>hold(false)}
        onScroll={e=>slideTo(Math.round(e.currentTarget.scrollLeft/e.currentTarget.clientWidth))}>
      <div className="dvHero">
        <div className="dvLine">
          <h2>Project overview</h2>
          <button onClick={() => visit('projects')}>
            My projects <ArrowUpRight />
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
      <div className="dvHero dvAnalysis">
        <h2>Project analytics</h2>
        <p>{projects.length} assignments · {parts[3].count+parts[4].count} completed</p>
        {parts.map(({label,status,color,count,length})=><button key={status} onClick={()=>visit('projects',status)}>
          {label}<span><i style={{width:length+'%',background:color}}/></span><b>{count}</b>
        </button>)}
      </div>
      </div>
      <div className="dvDots">
        {['Projects','Earnings','Analytics'].map((label,i)=><button key={label} aria-label={label+' slide'} aria-pressed={slide===i} onClick={()=>move(i)}><i/></button>)}
        {!reduced&&<button aria-label={paused?'Play slides':'Pause slides'} onClick={()=>pause(!paused)}>{paused?'▶':'Ⅱ'}</button>}
      </div>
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
