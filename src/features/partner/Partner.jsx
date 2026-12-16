import { appUrl } from '../../pwa'
import PreviewMenu from '../../components/PreviewMenu'
import { MotionConfig, motion } from 'motion/react'
import '@fontsource-variable/inter'
import '../../components/adl.css'
import { ThemeSwitch } from '../../components/ui'
import { Sheet, Brief, SwipeTask, DateStrip, Lifecycle, Ring, Refresh, Balance } from './FieldUI'
import { Evidence, Report } from './Report'
import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import {
  LayoutGrid,
  ListChecks,
  CalendarDays,
  IndianRupee,
  CircleUserRound,
  Bell,
  Phone,
  Navigation,
  ArrowRight,
  RotateCw,
  CalendarPlus,
  Target,
  ClipboardCheck,
  FileText,
  MonitorPlay,
  MessageSquare,
  HelpCircle,
} from 'lucide-react'
import { day, dateText, key, money, states, overdue } from '../distributor/data'
import { partnerPreview } from './preview'
import './partner.css'
import './field.css'

const tabs = [
  ['Home', LayoutGrid],
  ['Tasks', ListChecks],
  ['Meetings', CalendarDays],
  ['Earnings', IndianRupee],
  ['Profile', CircleUserRound],
]
const resources = {
  'Product brochure':
    'ApplePai Salon CRM brings booking, billing, client history and team schedules together. Owners can compare branches, managers can plan shifts, staff can check appointments and clients can book services.',
  'CRM demonstrations':
    'Start with the client booking screen. Show the manager calendar, then open the admin dashboard to compare branches.',
  'Sales pitch scripts':
    'How do you track repeat visits across your salons? May I show you how your team can check a client’s last service and book their next appointment in one place?',
  'Demo checklist':
    'Confirm branch count, team size and who handles bookings. Ask about missed appointments and reporting. Agree on a demo time and confirm permission to follow up.',
  'Help & support':
    'Open Tasks, accept an assignment and start it before reporting a visit. For a reassignment, correction or payout question, contact your distributor with the salon name and payment reference.',
}
const icons = {
  'Product brochure': FileText,
  'CRM demonstrations': MonitorPlay,
  'Sales pitch scripts': MessageSquare,
  'Demo checklist': ClipboardCheck,
  'Help & support': HelpCircle,
}
const now = () => new Date(Date.now() + 19800000).toISOString().slice(0, 16)
const sum = (rows, k) => rows.reduce((n, row) => n + Number(row[k] || 0), 0)
const replace = (rows, row) => rows.map((r) => (r.id === row.id ? row : r))
const uid = () => crypto.randomUUID()
function Field({ name, label, type = 'text', options, optional = false, ...props }) {
  const attrs = { name, required: !optional, ...props }
  return (
    <label>
      {label}
      {options ? (
        <select {...attrs}>
          {options.map((v) => (
            <option key={v}>{v}</option>
          ))}
        </select>
      ) : type === 'textarea' ? (
        <textarea rows="3" {...attrs} />
      ) : (
        <input type={type} {...attrs} />
      )}
    </label>
  )
}
function Cards({ rows, render }) {
  return rows.length ? (
    rows.map((r) => (
      <div key={r.id} className="pCard">
        {render(r)}
      </div>
    ))
  ) : (
    <div className="pCard">No items here yet.</div>
  )
}

export default function Partner({ preview }) {
  const [db, setDb] = useState(preview || partnerPreview)
  const [unavailable, setUnavailable] = useState(false)
  const active = db.partners.filter((r) => r.status === 'Active')
  const me = active.find((p) => p.id === db.demoPartner) || active[0]
  useEffect(() => {
    if (!preview) {
      try {
        sessionStorage.setItem(key, JSON.stringify(db))
      } catch {
        setUnavailable(true)
      }
    }
  }, [db])
  if (!me) return <Link to={appUrl('/distributor/partners')}>Activate a partner to preview field work</Link>
  return <Workspace key={me.id} {...{ db, setDb, me, active, preview, unavailable }} />
}
function Workspace({ db, setDb, me, active, preview, unavailable }) {
  const { section = 'home' } = useParams(),
    navigate = useNavigate()
  const [stage, setStage] = useState('All')
  const [modal, show] = useState(null),
    [toast, tell] = useState(''),
    [filter, setFilter] = useState('All'),
    [area, setArea] = useState(''),
    [period, setPeriod] = useState(day().slice(0, 7)),
    [selected, select] = useState(''),
    [documentFile, attach] = useState(null)
  const files = useRef(new Map())
  function refresh() {
    if (unavailable) {
      tell('Storage unavailable. Current changes are in memory only.')
      return
    }
    try {
      setDb(partnerPreview())
      tell('Preview refreshed')
    } catch {
      tell('Could not refresh. Your current records are still here.')
    }
  }
  function attachment(id) {
    const file = files.current.get(id)
    if (!file) return null
    return (
      <button
        type="button"
        className="pRow"
        onClick={() => {
          const link = document.createElement('a')
          link.href = URL.createObjectURL(file)
          link.download = file.name
          link.click()
          setTimeout(() => URL.revokeObjectURL(link.href), 1000)
        }}
      >
        Download {file.name}
      </button>
    )
  }
  const open = (title, row = {}) => {
    attach(null)
    show({ title, row })
  }
  const { title, row } = modal || {}
  useEffect(() => {
    show(null)
    if (!preview) {
      window.scrollTo({ top: 0, behavior: 'instant' })
      document.title = 'ApplePai · Partner ' + section
    }
  }, [section])
  useEffect(() => {
    if (toast) {
      const id = setTimeout(() => tell(''), 3000)
      return () => clearTimeout(id)
    }
  }, [toast])
  const go = (page, f = 'All') => {
    if (page === 'Opportunities') setStage(f)
    setFilter(page === 'Tasks' ? f : 'All')
    setArea('')
    navigate('/partner/' + page.toLowerCase())
  }
  const mine = (rows) => rows.filter((r) => r.partner === me.id)
  const tasks = mine(db.tasks),
    meetings = mine(db.meetings),
    deals = mine(db.deals),
    payments = mine(db.payments),
    history = mine(db.history)
  const salon = (id) => db.leads.find((l) => l.id === id)
  const leads = db.leads.filter((l) =>
    [...tasks, ...meetings, ...deals].some((r) => r.lead === l.id && r.status !== 'Cancelled'),
  )
  const lead = salon(row?.lead)
  const group = (t) =>
    !states.slice(0, 3).includes(t.status)
      ? t.status
      : overdue(t)
        ? 'Overdue'
        : t.date === day()
          ? 'Today'
          : 'Upcoming'
  const count = (f) => tasks.filter((t) => group(t) === f).length
  const pending = deals.filter((d) => d.status === 'Pending')
  const available = leads.filter(
    (l) =>
      ['Interested', 'Negotiation'].includes(l.status) &&
      !db.deals.some((d) => d.lead === l.id && d.status !== 'Rejected'),
  )
  const month = day().slice(0, 7),
    wins = deals.filter((d) => d.status === 'Approved' && d.created.startsWith(month)).length
  const upcoming = meetings
    .filter((m) => ['Proposed', 'Confirmed'].includes(m.status))
    .sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time))
  const schedule = [
    ...tasks.filter((t) => t.date === day() && group(t) === 'Today'),
    ...upcoming.filter((m) => m.date === day()),
    ...tasks.filter((t) => t.date === day() && t.status === 'Completed'),
  ]
  function save(changes, message, page = 'Assignments', item = row) {
    const event = {
      id: uid(),
      partner: me.id,
      team: item.team || me.team,
      record: item.id,
      lead: item.lead,
      date: day(),
      text: message,
    }
    setDb({
      ...db,
      ...changes,
      history: [event, ...db.history],
      alerts: [
        { page, text: [me.name, salon(item.lead)?.name, message].filter(Boolean).join(' · ') },
        ...db.alerts,
      ],
    })
    show(null)
    tell(
      message.startsWith('Visit reported') ? 'Visit reported · Task completed' : message.split(' · ')[0],
    )
  }
  function advance(t) {
    const status = states[states.indexOf(t.status) + 1]
    if (status === 'Completed') return open('Visit report', t)
    save(
      { tasks: replace(db.tasks, { ...t, status }) },
      'Task ' + status.toLowerCase(),
      'Assignments',
      t,
    )
  }
  function submit(e, report) {
    e.preventDefault()
    const f = report || Object.fromEntries(new FormData(e.currentTarget))
    if (title === 'Conversion request' && documentFile) f.attachment = documentFile
    if (f.attachment) {
      if (f.attachment.name) files.current.set(row.id, f.attachment)
      f.attachment = f.attachment.name
    }
    const common = {
      lead: row.lead,
      team: row.team || salon(f.lead || row.lead)?.team || me.team,
      partner: me.id,
      created: day(),
    }
    if (title === 'Profile & settings')
      return save(
        { partners: replace(db.partners, { ...me, ...f, reminders: !!f.reminders }) },
        'Profile saved',
        'Partners',
        me,
      )
    if (title === 'Visit report') {
      const follow = f.follow
        ? [
            {
              ...common,
              id: uid(),
              date: f.follow,
              time: f.followTime,
              type: 'Follow-up',
              status: 'Proposed',
              notes: f.notes,
            },
          ]
        : []
      save(
        {
          tasks: replace(db.tasks, { ...row, status: 'Completed' }),
          visits: [{ ...common, ...f, task: row.id, id: uid() }, ...db.visits],
          meetings: [...follow, ...db.meetings],
          leads: replace(db.leads, {
            ...lead,
            branches: +f.branches,
            status: f.interest === 'Undecided' ? 'Contacted' : f.interest,
          }),
        },
        [
          'Visit reported · Task completed',
          f.actual.replace('T', ' '),
          f.outcome,
          f.interest,
          f.branches + ' branches',
          'Consent: ' + f.consent,
          f.objections,
          f.reason,
          f.notes,
          f.attachment,
          f.follow && 'Follow up ' + f.follow + ' ' + f.followTime,
        ]
          .filter(Boolean)
          .join(' · '),
      )
    } else if (title === 'Conversion request') {
      const deal = { ...common, ...f, price: +f.price, status: 'Pending', id: row.id }
      save(
        { deals: [deal, ...db.deals] },
        'Conversion submitted · Pending approval',
        'Conversions',
        deal,
      )
    } else if (title === 'Meeting outcome') {
      const held = { ...row, ...f, status: f.outcome === 'No show' ? 'No show' : 'Held' }
      save(
        {
          meetings: replace(db.meetings, held),
          leads: ['Interested', 'Not interested', 'Negotiation'].includes(f.outcome)
            ? replace(db.leads, { ...lead, status: f.outcome })
            : db.leads,
        },
        'Meeting recorded · ' + f.outcome + ' · ' + f.notes,
        'Meetings',
      )
    } else {
      if (f.date + 'T' + f.time < now()) {
        e.currentTarget.elements.time.setCustomValidity('Choose a future meeting time')
        e.currentTarget.reportValidity()
        return
      }
      const m = row.id
        ? { ...row, ...f, previous: row.date + ' ' + row.time }
        : { ...common, ...f, id: uid(), type: 'Demo', status: 'Confirmed' }
      save(
        { meetings: row.id ? replace(db.meetings, m) : [m, ...db.meetings] },
        (row.id ? 'Meeting rescheduled' : 'Demo scheduled') + ' · ' + m.date + ' ' + m.time,
        'Meetings',
        m,
      )
    }
  }
  function simulate(d, status) {
    const approved = status === 'Approved'
    const payment = {
      lead: d.lead,
      team: d.team,
      partner: d.partner,
      id: uid(),
      created: day(),
      amount: Math.round(d.price * 0.05),
      eligible: 0,
      paid: 0,
      partnerAmount: Math.round(d.price * 0.1),
      partnerPaid: 0,
      reference: '',
      paidAt: '',
    }
    save(
      {
        deals: replace(db.deals, { ...d, status, reason: approved ? '' : 'Updated quotation required' }),
        payments: approved ? [payment, ...db.payments] : db.payments,
      },
      'Simulated admin review · ' + status,
      'Conversions',
      d,
    )
  }
  function contact(l) {
    return (
      <div className="pLine contactLine">
        {l.phone ? (
          <a href={'tel:' + l.phone}>
            <Phone />
            Call owner
          </a>
        ) : (
          <small>No phone on file</small>
        )}
        <a
          target="_blank"
          rel="noreferrer"
          href={
            'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(l.address || l.area)
          }
        >
          <Navigation />
          Directions
        </a>
      </div>
    )
  }
  function task(t) {
    const l = salon(t.lead),
      action = ['Accept task', 'Start task', 'Report visit'][states.indexOf(t.status)]
    const days = Math.round((Date.parse(t.date) - Date.parse(day())) / 86400000)
    return (
      <SwipeTask details={() => open('Salon details', t)}>
        <div className="pLine">
          <span
            className={
              'pTag ' +
              (overdue(t) || (t.priority === 'High' && action) ? 'urgent' : action ? '' : 'done')
            }
          >
            {overdue(t) ? 'Overdue' : action ? t.priority + ' priority' : t.status}
          </span>
          <small>
            {overdue(t) && t.priority + ' · '}
            {action
              ? days === 0
                ? 'Due today'
                : days < 0
                  ? -days + 'd late · ' + dateText(t.date)
                  : 'In ' + days + 'd · ' + dateText(t.date)
              : dateText(t.date)}
          </small>
        </div>
        <button className="pName" onClick={() => open('Salon details', t)}>
          {l.name}
          <ArrowRight />
        </button>
        <p>
          {l.area} · {t.status}
        </p>
        {action && (
          <>
            <details>
              <summary>Assignment instructions</summary>
              <p>{t.notes || l.notes || 'No instructions'}</p>
            </details>
            {contact(l)}
            <motion.button
              key={t.status}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="pMain"
              onClick={() => advance(t)}
            >
              {action} <ArrowRight />
            </motion.button>
          </>
        )}
      </SwipeTask>
    )
  }
  function meeting(m) {
    return (
      <>
        <div className="pLine">
          <span className="pTag">
            {m.type} · {m.status}
          </span>
          <small>
            {dateText(m.date)} · {m.time}
          </small>
        </div>
        <button className="pName" onClick={() => open('Salon details', m)}>
          {salon(m.lead).name}
          <ArrowRight />
        </button>
        <p>
          {[m.mode, m.location || salon(m.lead).area, m.outcome, m.notes].filter(Boolean).join(' · ')}
        </p>
        {m.previous && <small>Previously {m.previous}</small>}
        {upcoming.includes(m) && (
          <div className="pLine">
            <button onClick={() => open('Reschedule', m)}>Reschedule</button>
            <button onClick={() => open('Meeting outcome', m)}>Record outcome</button>
          </div>
        )}
      </>
    )
  }
  const toolkit = (
    <>
      <h2>Marketing toolkit</h2>
      <div className="pCard">
        {Object.keys(resources).map((r) => {
          const Icon = icons[r]
          return (
            <button key={r} className="pRow" onClick={() => open(r)}>
              <Icon />
              {r}
              <ArrowRight />
            </button>
          )
        })}
      </div>
    </>
  )
  const demo = (
    <button className="pMain" onClick={() => open('Schedule demo')} disabled={!leads.length}>
      Schedule demo
    </button>
  )
  const stats = ['Today', 'Upcoming', 'Overdue', 'Completed']
  const periodRows = payments.filter((r) => r.created.startsWith(period))
  const approved = sum(periodRows, 'partnerAmount'),
    received = sum(periodRows, 'partnerPaid')
  const eligible = periodRows.reduce(
    (n, r) =>
      n + Math.max(r.partnerPaid, r.partnerEligible ?? (r.eligible >= r.amount ? r.partnerAmount : 0)),
    0,
  )
  const totals = {
    Estimated:
      sum(
        pending.filter((d) => d.created.startsWith(period)),
        'price',
      ) * 0.1,
    Approved: approved,
    Eligible: eligible,
    'Pending payout': eligible - received,
    Received: received,
    Reversed: sum(periodRows, 'reversed'),
  }
  const alerts = [
    ...(me.notices || []),
    ...tasks
      .filter((t) => group(t) === 'Overdue' || t.status === 'Assigned')
      .map((t) => salon(t.lead).name + ' · ' + (overdue(t) ? 'Overdue' : 'New task')),
    ...upcoming.map((m) => salon(m.lead).name + ' · ' + m.date + ' ' + m.time),
    ...deals.map((d) => salon(d.lead).name + ' · ' + d.status),
  ]
  const home = section === 'home'
  return (
    <MotionConfig reducedMotion="user" transition={{ type: 'spring', stiffness: 410, damping: 35 }}>
      <div className="partner">
        <div className="pWrap">
          <div className="pLine pHead">
            <button onClick={() => go('Home')}>
              <img src="/mark.svg" width="26" height="26" alt="" />
              ApplePai
            </button>
            <span>Marketing partner</span>
            {!preview && (
              <button aria-label="Refresh preview" onClick={refresh}>
                <RotateCw />
              </button>
            )}
            <button aria-label="Notifications" onClick={() => open('Notifications')}>
              <Bell />
              {me.reminders !== false && alerts.length > 0 && <i />}
            </button>
            <button className="pAvatar" aria-label="My profile" onClick={() => go('Profile')}>
              {me.name
                .split(' ')
                .map((n) => n[0])
                .slice(0, 2)}
            </button>
          </div>
          <nav aria-label="Partner navigation">
            {tabs.map(([label, Icon]) => (
              <button
                key={label}
                aria-current={section === label.toLowerCase() ? 'page' : undefined}
                onClick={() => go(label)}
              >
                {section === label.toLowerCase() && <motion.i layoutId="partnerActive" />}
                <motion.span animate={{ scale: section === label.toLowerCase() ? 1.08 : 1 }}>
                  <Icon />
                </motion.span>
                {label}
              </button>
            ))}
          </nav>
          {!preview && <Refresh refresh={refresh} />}
          <main key={section}>
            {unavailable && <p role="alert">Storage unavailable. Changes will be lost on reload.</p>}
            {home ? (
              <>
                <div className="salutation">
                  <small>
                    {dateText(day())} · {db.teams.find((t) => t.id === me.team)?.name}
                  </small>
                  <h1>
                    {+now().slice(11, 13) < 12
                      ? 'Good morning'
                      : +now().slice(11, 13) < 17
                        ? 'Good afternoon'
                        : 'Good evening'}
                    , {me.name.split(' ')[0]}
                  </h1>
                </div>
                <Brief
                  {...{ tasks, go, wins, stats, count }}
                  balance={sum(
                    payments.filter((r) => r.created.startsWith(month)),
                    'partnerAmount',
                  )}
                />
                <div className="pQuick">
                  {[
                    [ClipboardCheck, 'My tasks', () => go('Tasks')],
                    [CalendarPlus, 'Schedule demo', () => open('Schedule demo')],
                    [Target, 'Opportunities', () => go('Opportunities')],
                    [IndianRupee, 'Earnings', () => go('Earnings')],
                  ].map(([Icon, label, action]) => (
                    <button key={label} onClick={action}>
                      <Icon />
                      {label}
                    </button>
                  ))}
                </div>
                {count('Overdue') > 0 && (
                  <button className="reminder" onClick={() => go('Tasks', 'Overdue')}>
                    {count('Overdue')} overdue {count('Overdue') === 1 ? 'task' : 'tasks'} · Review now{' '}
                    <ArrowRight />
                  </button>
                )}
                <div className="pColumns">
                  <div>
                    <div className="pLine">
                      <h2>Today’s schedule</h2>
                      <button onClick={() => go('Tasks')}>
                        All tasks <ArrowRight />
                      </button>
                    </div>
                    <Cards rows={schedule} render={(r) => (r.time ? meeting(r) : task(r))} />
                    <h2>Upcoming appointments</h2>
                    <Cards rows={upcoming.filter((m) => m.date > day()).slice(0, 3)} render={meeting} />
                  </div>
                  <div>
                    <h2>Monthly sales goal</h2>
                    <div className="pCard">
                      <div className="pLine">
                        <div>
                          <p>Successful conversions</p>
                          <strong>
                            {wins} <small>/ 10</small>
                          </strong>
                          <p>{wins >= 10 ? 'Goal reached' : 10 - wins + ' more to reach your goal'}</p>
                        </div>
                        <Ring percent={wins * 10} />
                      </div>
                      <button className="pRow" onClick={() => go('Earnings')}>
                        Commission this month ·{' '}
                        {money(
                          sum(
                            payments.filter((r) => r.created.startsWith(month)),
                            'partnerAmount',
                          ),
                        )}
                        <ArrowRight />
                      </button>
                    </div>
                    <h2>My opportunities</h2>
                    <div className="pCard">
                      {['Interested', 'Negotiation', 'Pending approval'].map((s, i) => {
                        const n =
                          i === 2 ? pending.length : available.filter((l) => l.status === s).length
                        return (
                          <button
                            className="pBar"
                            key={s}
                            onClick={() => go('Opportunities', i === 2 ? 'Pending' : s)}
                          >
                            <span className="pLine">
                              {s}
                              <b>{n}</b>
                            </span>
                            <progress value={n} max={Math.max(1, available.length + pending.length)} />
                          </button>
                        )
                      })}
                    </div>
                    {toolkit}
                  </div>
                </div>
              </>
            ) : section === 'tasks' ? (
              <>
                <h1>My tasks</h1>
                <small>Tap a salon or swipe a card for details and actions.</small>
                <div className="pFilters">
                  <select
                    aria-label="Task status"
                    value={filter}
                    onChange={(e) => setFilter(e.target.value)}
                  >
                    {['All', ...stats, ...states.slice(0, 3), 'Cancelled'].map((f) => (
                      <option key={f}>{f}</option>
                    ))}
                  </select>
                  <select aria-label="Location" value={area} onChange={(e) => setArea(e.target.value)}>
                    <option value="">All locations</option>
                    {[...new Set(tasks.map((t) => salon(t.lead).area))].map((a) => (
                      <option key={a}>{a}</option>
                    ))}
                  </select>
                </div>
                <div className="pGrid">
                  <Cards
                    rows={tasks
                      .filter(
                        (t) =>
                          (!area || salon(t.lead).area === area) &&
                          (filter === 'All' || group(t) === filter || t.status === filter),
                      )
                      .sort(
                        (a, b) =>
                          Number(!states.slice(0, 3).includes(a.status)) -
                            Number(!states.slice(0, 3).includes(b.status)) ||
                          a.date.localeCompare(b.date),
                      )}
                    render={task}
                  />
                </div>
              </>
            ) : section === 'meetings' ? (
              <>
                <h1>Meetings</h1>
                {demo}
                <DateStrip {...{ meetings, selected, select }} />
                <h2>Scheduled</h2>
                <div className="pGrid">
                  <Cards
                    rows={upcoming.filter((m) => !selected || m.date === selected)}
                    render={meeting}
                  />
                </div>
                <h2>Meeting history</h2>
                <div className="pGrid">
                  <Cards
                    rows={meetings.filter(
                      (m) => !upcoming.includes(m) && (!selected || m.date === selected),
                    )}
                    render={meeting}
                  />
                </div>
              </>
            ) : section === 'opportunities' ? (
              <>
                <h1>My opportunities</h1>
                <div className="pStages" role="group" aria-label="Opportunity stage">
                  {['All', 'Interested', 'Negotiation', 'Pending', 'Approved', 'Rejected'].map((s) => (
                    <button key={s} aria-pressed={stage === s} onClick={() => setStage(s)}>
                      {s} ·{' '}
                      {s === 'All'
                        ? available.length + deals.length
                        : [...available, ...deals].filter((d) => d.status === s).length}
                    </button>
                  ))}
                </div>
                {['All', 'Interested', 'Negotiation'].includes(stage) && (
                  <>
                    <h2>Interested salons & negotiation</h2>
                    <div className="pGrid">
                      <Cards
                        rows={available.filter((l) => stage === 'All' || l.status === stage)}
                        render={(l) => (
                          <>
                            <b>{l.name}</b>
                            <p>
                              {l.status} · {l.area}
                            </p>
                            <button
                              className="pMain"
                              onClick={() =>
                                open('Conversion request', { lead: l.id, id: uid(), team: l.team })
                              }
                            >
                              Request conversion
                            </button>
                          </>
                        )}
                      />
                    </div>
                  </>
                )}
                {['All', 'Pending', 'Approved', 'Rejected'].includes(stage) && (
                  <>
                    <h2>Conversion requests</h2>
                    <div className="pGrid">
                      <Cards
                        rows={deals.filter((d) => stage === 'All' || d.status === stage)}
                        render={(d) => (
                          <>
                            <div className="pLine">
                              <b>{salon(d.lead).name}</b>
                              <span
                                className={
                                  'pTag ' +
                                  (d.status === 'Approved'
                                    ? 'done'
                                    : d.status === 'Rejected'
                                      ? 'urgent'
                                      : '')
                                }
                              >
                                {d.status === 'Pending' ? 'Pending approval' : d.status}
                              </span>
                            </div>
                            <p>
                              {money(d.price)} · {d.scope}
                            </p>
                            <small>
                              {dateText(d.created)} {d.reason} {d.attachment}
                            </small>
                            {attachment(d.id)}
                            {d.status === 'Pending' && (
                              <details>
                                <summary>Simulate admin review</summary>
                                <div className="pLine">
                                  <button onClick={() => simulate(d, 'Approved')}>
                                    Simulate approval
                                  </button>
                                  <button onClick={() => simulate(d, 'Rejected')}>
                                    Simulate rejection
                                  </button>
                                </div>
                              </details>
                            )}
                          </>
                        )}
                      />
                    </div>
                  </>
                )}
              </>
            ) : section === 'earnings' ? (
              <>
                <h1>My earnings</h1>
                <div className="pFilters">
                  <select
                    aria-label="Period"
                    value={period.length}
                    onChange={(e) => setPeriod(day().slice(0, +e.target.value))}
                  >
                    <option value="7">Monthly</option>
                    <option value="4">Yearly</option>
                  </select>
                  {period.length === 7 ? (
                    <input
                      aria-label="Month"
                      type="month"
                      value={period}
                      onChange={(e) => e.target.value && setPeriod(e.target.value)}
                    />
                  ) : (
                    <select aria-label="Year" value={period} onChange={(e) => setPeriod(e.target.value)}>
                      {[
                        ...new Set(
                          [day(), ...payments.map((r) => r.created), ...deals.map((r) => r.created)].map(
                            (d) => d.slice(0, 4),
                          ),
                        ),
                      ].map((y) => (
                        <option key={y}>{y}</option>
                      ))}
                    </select>
                  )}
                </div>
                <Balance key={period.length} {...{ period, approved, received }} rows={periodRows} />
                <h2>{me.name} · Commission statement</h2>
                <p>By conversion date · Estimated at a sample rate of 10% on pending requests.</p>
                <div className="pGrid pTotals">
                  {Object.entries(totals).map(([k, v]) => (
                    <div className="pCard" key={k}>
                      {k}
                      <strong>{money(v)}</strong>
                    </div>
                  ))}
                </div>
                <button className="pMain" onClick={() => window.print()}>
                  Print statement
                </button>
                <h2>Payment history</h2>
                <Cards
                  rows={periodRows}
                  render={(r) => (
                    <>
                      <div className="pLine">
                        <b>{salon(r.lead).name}</b>
                        {money(r.partnerPaid)} received
                      </div>
                      <p>
                        {r.reversed
                          ? 'Reversed ' + money(r.reversed)
                          : money(r.partnerAmount) + ' approved'}{' '}
                        ·{' '}
                        {r.partnerPaid
                          ? (r.partnerReference || r.reference) + ' · ' + (r.partnerPaidAt || r.paidAt)
                          : r.created}
                      </p>
                    </>
                  )}
                />
              </>
            ) : (
              <>
                <h1>{me.name}</h1>
                <div className="pLine profileMode">
                  Appearance <ThemeSwitch />
                </div>
                <p>
                  {me.email} · {me.phone}
                </p>
                <div className="pCard">
                  {['Profile & settings', 'Notifications', 'Opportunities'].map((s) => (
                    <button
                      key={s}
                      className="pRow"
                      onClick={() => (s === 'Opportunities' ? go(s) : open(s))}
                    >
                      {s}
                      <ArrowRight />
                    </button>
                  ))}
                </div>
                {toolkit}
                <h2>Preview controls</h2>
                <PreviewMenu />
                <div className="pCard">
                  <label>
                    View as partner
                    <select
                      value={me.id}
                      onChange={(e) => setDb({ ...db, demoPartner: e.target.value })}
                    >
                      {active.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <Link to={appUrl('/login')}>
                    All dashboard previews <ArrowRight />
                  </Link>
                  <Link to={appUrl('/distributor/assignments')}>
                    Distributor assignments <ArrowRight />
                  </Link>
                </div>
              </>
            )}
          </main>
          <p className="pNote">Interactive preview · Sample data · Times in IST</p>
          {modal && (
            <Sheet key={title} title={title} close={() => show(null)}>
              {title === 'Visit report' ? (
                <Report task={row} {...{ lead, now, submit, files }} />
              ) : title === 'Salon details' ? (
                <>
                  <h3>{lead.name}</h3>
                  {tasks.includes(row) && (
                    <Lifecycle status={row.status} visited={db.visits?.some((v) => v.task === row.id)} />
                  )}
                  <p>
                    {lead.owner} · {lead.phone} · {lead.branches}{' '}
                    {Number(lead.branches) === 1 ? 'branch' : 'branches'}
                  </p>
                  <p>
                    {lead.address || lead.area} {lead.locations}
                  </p>
                  {contact(lead)}
                  <h2>Instructions</h2>
                  <p>{row.notes || lead.notes || 'No instructions'}</p>
                  <button className="pRow" onClick={() => open('Schedule demo', { lead: lead.id })}>
                    Schedule demo <ArrowRight />
                  </button>
                  <h2>Interaction history</h2>
                  {attachment(row.id)}
                  {history
                    .filter((h) => h.lead === lead.id)
                    .map((h) => (
                      <p className="pEvent" key={h.id}>
                        {dateText(h.date)} · {h.text}
                      </p>
                    ))}
                  {meetings
                    .filter((m) => m.lead === lead.id)
                    .map((m) => (
                      <p className="pEvent" key={m.id}>
                        {m.date} · {m.type} · {m.outcome || m.status} {m.notes}
                      </p>
                    ))}
                  {tasks.includes(row) && states.slice(0, 3).includes(row.status) && (
                    <footer>
                      <button className="pMain" onClick={() => advance(row)}>
                        {['Accept task', 'Start task', 'Report visit'][states.indexOf(row.status)]}
                      </button>
                    </footer>
                  )}
                </>
              ) : title === 'Notifications' ? (
                alerts.length ? (
                  alerts.map((a, i) => <p key={i}>{a}</p>)
                ) : (
                  <p>You’re all caught up.</p>
                )
              ) : resources[title] ? (
                <>
                  <article className="resourceSheet">
                    <small>ApplePai · Salon CRM</small>
                    <h3>{title === 'Product brochure' ? 'One workspace for every branch' : title}</h3>
                    <p>{resources[title]}</p>
                    {title === 'Product brochure' && (
                      <ul>
                        <li>Plan appointments and staff shifts.</li>
                        <li>Keep client preferences and service history together.</li>
                        <li>Compare collections across locations.</li>
                      </ul>
                    )}
                  </article>
                  {title === 'Help & support' ? (
                    <a href={'mailto:' + db.profile.email}>
                      {db.profile.organization} · {db.profile.email}
                    </a>
                  ) : title === 'CRM demonstrations' ? (
                    <a href="/#gallery" target="_blank" rel="noreferrer">
                      Open dashboard demos
                    </a>
                  ) : (
                    <a
                      href={
                        'data:text/plain;charset=utf-8,' +
                        encodeURIComponent('ApplePai Salon CRM\n\n' + resources[title])
                      }
                      download={title + '.txt'}
                    >
                      Download material
                    </a>
                  )}
                </>
              ) : (
                <form
                  onSubmit={submit}
                  onChange={(e) => {
                    e.currentTarget.elements.time?.setCustomValidity('')
                  }}
                >
                  {lead && <b>{lead.name}</b>}
                  {title === 'Conversion request' ? (
                    <>
                      <Field name="price" label="Agreed quotation (₹)" type="number" min="1" />
                      <Field name="scope" label="Project scope" type="textarea" />
                      <Field
                        name="confirmed"
                        type="checkbox"
                        label="Owner confirmed the scope and quote"
                      />
                    </>
                  ) : title === 'Profile & settings' ? (
                    <>
                      <Field name="name" label="Full name" defaultValue={me.name} />
                      <Field name="phone" label="Mobile" type="tel" optional defaultValue={me.phone} />
                      <Field name="email" label="Email" type="email" defaultValue={me.email} />
                      <Field
                        name="reminders"
                        label="Show notification badge"
                        type="checkbox"
                        optional
                        defaultChecked={me.reminders !== false}
                      />
                    </>
                  ) : title === 'Meeting outcome' ? (
                    <>
                      <Field
                        name="outcome"
                        label="Outcome"
                        options={['Interested', 'Negotiation', 'Follow-up', 'Not interested', 'No show']}
                      />
                      <Field name="notes" label="Meeting notes" type="textarea" />
                    </>
                  ) : (
                    <>
                      {!lead && (
                        <label>
                          Salon
                          <select name="lead" required>
                            {leads.map((l) => (
                              <option value={l.id} key={l.id}>
                                {l.name}
                              </option>
                            ))}
                          </select>
                        </label>
                      )}
                      <Field
                        name="date"
                        label="Date"
                        type="date"
                        min={day()}
                        defaultValue={row.date || day(1)}
                      />
                      <Field name="time" label="Time" type="time" defaultValue={row.time || '11:00'} />
                      <Field
                        name="mode"
                        label="Format"
                        options={['Offline', 'Online']}
                        defaultValue={row.mode}
                      />
                      <Field
                        name="location"
                        label="Location or meeting link"
                        defaultValue={row.location || lead?.area}
                      />
                      <Field name="notes" label="Notes" optional defaultValue={row.notes} />
                    </>
                  )}
                  {title === 'Conversion request' && <Evidence file={documentFile} change={attach} />}
                  <button className="pMain">
                    {title === 'Conversion request' ? 'Submit request' : 'Save'}
                  </button>
                </form>
              )}
            </Sheet>
          )}
          {toast && (
            <div className="pToast" role="status">
              {toast}
            </div>
          )}
        </div>
      </div>
    </MotionConfig>
  )
}
