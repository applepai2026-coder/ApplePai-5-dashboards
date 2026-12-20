import { useState, useEffect, useRef } from 'react'
import { animate, motion, useDragControls, useReducedMotion } from 'motion/react'
import { ChevronLeft, ChevronRight, Check, X, Trophy, Wallet, ArrowRight, Play, Pause } from 'lucide-react'
import { day, dateText, money } from '../distributor/data'

export function Sheet({ title, children, close }) {
  const ref = useRef(null),
    drag = useDragControls()
  useEffect(() => {
    const el = ref.current
    el.showModal()
    return () => el.close()
  }, [])
  return (
    <motion.dialog
      ref={ref}
      className={title === 'Visit report' ? 'pReport' : ''}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
      drag="y"
      dragControls={drag}
      dragListener={false}
      dragSnapToOrigin
      dragConstraints={{ top: 0, bottom: 0 }}
      dragElastic={{ top: 0, bottom: 0.86 }}
      onDragEnd={(e, { offset, velocity }) => {
        if (
          e.type !== 'pointercancel' &&
          offset.y > 18 &&
          offset.y + velocity.y * 0.17 > Math.min(145, ref.current.offsetHeight * 0.38)
        )
          close()
      }}
    >
      <header className="pLine">
        <div className="pGrip" onPointerDown={(e) => drag.start(e)} />
        <h2>{title}</h2>
        <button aria-label="Close" onClick={close}>
          <X />
        </button>
      </header>
      {children}
    </motion.dialog>
  )
}

export function Refresh({ refresh }) {
  const start = useRef(null),
    [distance, pull] = useState(0)
  useEffect(() => {
    const root = document.querySelector('.partner')
    const begin = (e) => {
      start.current =
        window.scrollY <= 0 &&
        e.touches.length === 1 &&
        !e.target.closest('dialog,nav,.slides,.swipeTask')
          ? e.touches[0]
          : null
    }
    let delta = 0
    function move(e) {
      const first = start.current
      if (!first) return
      const touch = e.touches[0],
        dy = touch.clientY - first.clientY
      if (e.touches.length !== 1 || Math.abs(touch.clientX - first.clientX) > 32 || dy < 0)
        return reset()
      delta = Math.min(75, dy * 0.52)
      pull(delta)
    }
    function reset() {
      start.current = null
      delta = 0
      pull(0)
    }
    function finish() {
      if (delta > 55) refresh()
      reset()
    }
    const events = { touchstart: begin, touchmove: move, touchend: finish, touchcancel: reset }
    for (const [name, fn] of Object.entries(events)) root.addEventListener(name, fn, { passive: true })
    return () => {
      for (const [name, fn] of Object.entries(events)) root.removeEventListener(name, fn)
    }
  }, [refresh])
  return (
    <motion.div className="pull" animate={{ height: distance }}>
      {distance > 0 && (distance > 55 ? 'Release to refresh' : 'Pull to refresh')}
    </motion.div>
  )
}

export function Ring({ percent }) {
  return (
    <div className="fieldRing">
      <svg viewBox="0 0 90 90" aria-hidden="true">
        <circle cx="45" cy="45" r="38" opacity=".17" />
        <motion.circle
          pathLength="100"
          cx="45"
          cy="45"
          r="38"
          initial={false}
          animate={{ strokeDasharray: Math.min(percent, 100) + ' 100' }}
          strokeLinecap="round"
        />
      </svg>
      <b>{percent}%</b>
    </div>
  )
}

export function Brief({ tasks, go, wins, balance, stats, count, period }) {
  const [page, setPage] = useState(0),
    track = useRef(null),
    reduced = useReducedMotion()
  const [paused,pause]=useState(false)
  useEffect(()=>{
    if(reduced||paused)return
    const id=setInterval(()=>{if(!document.hidden&&!track.current?.matches(':has(:focus-visible),:active'))jump((page+1)%3)},2800)
    return ()=>clearInterval(id)
  },[page,paused,reduced])
  const due = tasks.filter((t) => t.date.startsWith(period) && t.status !== 'Cancelled')
  const done = due.filter((t) => t.status === 'Completed').length
  const slides = [
    [
      'Task progress',
      done + ' / ' + due.length + ' tasks',
      due.length
        ? due.length === done
          ? 'All tasks complete'
          : due.length - done + ' remaining'
        : 'No tasks due',
      Math.round((100 * done) / (due.length || 1)),
      'Projects',
    ],
    [
      'Paid amount',money(wins),'View earnings',null,'Earnings',
    ],
    ['Pending amount', money(balance), 'View earnings', null, 'Earnings'],
  ]
  function jump(i) {
    track.current.scrollTo({
      left: i * track.current.clientWidth,
      behavior: reduced ? 'instant' : 'smooth',
    })
  }
  return (
    <div className="brief">
      <div
        className="slides"
        ref={track}
        onScroll={(e) => setPage(Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth))}
      >
        {slides.map(([label, value, detail, pct, target], i) => (
          <button
            key={label}
            onClick={() => go(target, i === 0 ? 'Open' : i === 1 ? 'Paid' : 'Pending')}
            onFocus={(e) => {
              if (e.currentTarget.matches(':focus-visible')) jump(i)
            }}
          >
            <span>
              {label}
              <strong>{value}</strong>
              {detail} <ArrowRight />
            </span>
            {i === 1 ? <Trophy className="bigWallet" /> : pct === null ? <Wallet className="bigWallet" /> : <Ring percent={pct} />}
          </button>
        ))}
      </div>
      <div className="pageDots">
        {slides.map(([label], i) => (
          <button key={label} aria-label={label} aria-pressed={page === i} onClick={() => jump(i)} />
        ))}
      </div>
      {!reduced&&<button type="button" className="pjPause" aria-label={paused?"Resume slides":"Pause slides"} onClick={()=>pause(!paused)}>{paused?<Play/>:<Pause/>}</button>}
      <div className="briefStats">
        {stats.map((f) => (
          <button key={f} onClick={() => go('Projects', f)}>
            <strong>{count(f)}</strong>
            {f}
          </button>
        ))}
      </div>
    </div>
  )
}

export function SwipeTask({ children, details }) {
  const timer = useRef(),
    fired = useRef(false),
    pos = useRef()
  const stop = () => clearTimeout(timer.current)
  useEffect(() => stop, [])
  return (
    <motion.div
      className="swipeTask"
      drag="x"
      dragConstraints={{ left: 0, right: 0 }}
      dragElastic={0.36}
      dragSnapToOrigin
      onDragEnd={(e, { offset, velocity }) => {
        if (
          !fired.current &&
          e.type !== 'pointercancel' &&
          Math.abs(offset.x) > 32 &&
          Math.abs(offset.x + velocity.x * 0.13) > 84
        )
          details()
      }}
      onPointerDown={(e) => {
        fired.current = false
        if (e.target.closest('button,a,summary')) return
        pos.current = [e.clientX, e.clientY]
        timer.current = setTimeout(() => {
          fired.current = true
          details()
        }, 550)
      }}
      onPointerMove={(e) => {
        const p = pos.current
        if (p && Math.hypot(e.clientX - p[0], e.clientY - p[1]) > 9) stop()
      }}
      onPointerUp={stop}
      onPointerCancel={stop}
      onPointerLeave={stop}
    >
      {children}
    </motion.div>
  )
}

export function Lifecycle({ status, visited }) {
  const steps = ['Assigned', 'Accepted', 'In progress', 'Visit reported', 'Completed']
  const current = steps.indexOf(status)
  if (current < 0) return null
  return (
    <div className="lifecycle" aria-label={'Task status ' + status}>
      {steps.map((s, i) => (
        <span key={s} title={s} className={i <= current && (i !== 3 || visited) ? 'reached' : ''}>
          <motion.i initial={false} animate={{ scale: i === current ? 1.14 : 1 }}>
            {i <= current && (i !== 3 || visited) ? <Check /> : i + 1}
          </motion.i>
          {s}
        </span>
      ))}
    </div>
  )
}

export function DateStrip({ meetings, selected, select }) {
  const [offset, shift] = useState(0)
  const strip = useRef()
  const days = Array.from({ length: 14 }, (_, i) => day(offset + i))
  return (
    <section className="week">
      <div className="pLine">
        <button
          aria-label="Previous week"
          onClick={() => {
            shift(offset - 7)
            select('')
          }}
        >
          <ChevronLeft />
        </button>
        <b>{dateText(days[0])}</b>
        <button
          aria-label="Next week"
          onClick={() => {
            shift(offset + 7)
            select('')
          }}
        >
          <ChevronRight />
        </button>
        <button
          onClick={() => {
            select('')
            shift(0)
            strip.current.scrollLeft = 0
          }}
        >
          All dates
        </button>
      </div>
      <motion.div
        ref={strip}
        key={offset}
        className="dateStrip"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
      >
        {days.map((d) => (
          <button
            key={d}
            aria-label={dateText(d)}
            aria-pressed={selected === d}
            onClick={() => select(selected === d ? '' : d)}
          >
            {new Date(d + 'T12:00').toLocaleDateString('en-IN', { weekday: 'short' })}
            <b>{Number(d.slice(-2))}</b>
            {d === selected && <motion.i layoutId="partnerDate" />}
            <i style={{ opacity: meetings.some((m) => m.date === d) ? 1 : 0 }} />
          </button>
        ))}
      </motion.div>
      {selected && <small>Showing {dateText(selected)}</small>}
    </section>
  )
}

export function Balance({ period, rows, earned, received, pending }) {
  const [spot, pick] = useState(null),
    value = useRef(null),
    last = useRef(0),
    reduce = useReducedMotion()
  useEffect(() => {
    const run = animate(last.current, earned, {
      duration: reduce ? 0 : 0.4,
      onUpdate: (n) => {
        last.current = n
        if (value.current) value.current.textContent = money(Math.round(n))
      },
    })
    return () => run.stop()
  }, [earned, reduce])
  const daily=period.length===10,yearly = period.length === 4
  const data = Array.from({ length: daily?1:yearly ? 12 : 5 }, (_, i) => ({
    label: daily?period:yearly ? new Date(2020, i).toLocaleDateString('en-IN', { month: 'short' }) : 'W' + (i + 1),
    amount: 0,
  }))
  for (const r of rows)
    data[
      daily?0:yearly ? Number((r.earnedAt || r.created).slice(5, 7)) - 1 : Math.floor((Number((r.earnedAt || r.created).slice(-2)) - 1) / 7)
    ].amount += r.partnerEligible
  const max = Math.max(1, ...data.map((d) => d.amount))
  return (
    <div className="walletBrief">
      <div className="pLine">
        Earned commission <Wallet />
      </div>
      <strong ref={value} aria-label={money(earned)} />
      <p>{money(pending)} pending · {money(received)} received</p>
      <div className="earningBars">
        {data.map(({ amount, label }, i) => (
          <button
            key={label}
            onFocus={() => pick(i)}
            onClick={() => pick(i)}
            onPointerEnter={() => pick(i)}
            aria-label={label + ' ' + money(amount)}
            aria-pressed={spot === i}
          >
            <motion.i animate={{ height: 4 + (amount / max) * 58 }} />
            {label}
          </button>
        ))}
      </div>
      <div aria-live="polite">
        {data[spot]
          ? data[spot].label + ' · ' + money(data[spot].amount)
          : daily?'Daily commission · '+money(earned):'Select a ' + (yearly ? 'month' : 'week') + ' to inspect earnings'}
      </div>
    </div>
  )
}
