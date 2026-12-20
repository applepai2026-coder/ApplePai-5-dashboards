import {PersonalFinance} from '../PersonalFinance'
import {ProjectBoard,SharePayment,SiteActions,Tabs,Period,downloadStatement} from '../ProjectUI'
import { appUrl } from '../../pwa'
import { Segmented } from '../../components/Controls'
import { taskGroup, taskList, salesStage, statement } from './fieldWork'
import PreviewMenu from '../../components/PreviewMenu'
import { MotionConfig, motion } from 'motion/react'
import '@fontsource-variable/inter'
import '../../components/adl.css'
import { ThemeSwitch } from '../../components/ui'
import { Sheet, Brief, SwipeTask, DateStrip, Lifecycle, Refresh, Balance } from './FieldUI'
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
  MonitorPlay,
  HelpCircle,
} from 'lucide-react'
import { day, dateText, key, money, states, overdue } from '../distributor/data'
import { load } from '../admin/model'
import { CRM, confirmTransfer, successful } from '../business'
const partnerPreview = () => load().s
import './partner.css'
import './field.css'

const tabs = [
  ['Home', LayoutGrid],
  ['Projects', ListChecks],
  ['Meetings', CalendarDays],
  ['Earnings', IndianRupee],
  ['Profile', CircleUserRound],
]
const resources = {
  'CRM demo': 'Show the owner how clients book a service, how staff see their day and how managers track branch performance.',
  'Help & support':
    'Open Projects, accept an assignment and start it before reporting a visit. For a reassignment, correction or payout question, contact your distributor with the salon name and payment reference.',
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

export default function Partner({ preview, remote }) {
  const [local, change] = useState(remote?.data || preview || partnerPreview)
  const db=remote?.data||local, setDb=remote?(value)=>remote.save(value):change
  const [unavailable, setUnavailable] = useState(false)
  const active = db.partners.filter((r) => r.status === 'Active')
  const me = active.find((p) => p.id === db.demoPartner) || active[0]
  useEffect(() => {
    if (!preview && !remote) {
      try {
        sessionStorage.setItem(key, JSON.stringify(db))
      } catch {
        setUnavailable(true)
      }
    }
  }, [db])
  if (!me) return <Link to={appUrl('/distributor/partners')}>Activate a partner to preview field work</Link>
  return <Workspace key={me.id} {...{ db, setDb, me, active, preview, remote, unavailable }} />
}
function Workspace({ db, setDb, me, active, preview, remote, unavailable }) {
  const { section: route = 'home' } = useParams(), section=route==='tasks'?'projects':route,
    [homePeriod,changeHome]=useState(day().slice(0,7)),[earnTab,chooseEarn]=useState(0),
    navigate = useNavigate()
  const [stage, setStage] = useState('Ready')
  const [meetingView, setMeetingView] = useState('Scheduled')
  const [modal, show] = useState(null),
    [toast, tell] = useState(''),
    [filter, setFilter] = useState('Open'),
    [area, setArea] = useState(''),
    [period, setPeriod] = useState(day().slice(0, 7)),
    [selected, select] = useState(''),
    [documentFile, attach] = useState(null)
  const files = useRef(new Map())
  function refresh() {
    if(remote)return remote.refresh()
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
    if(remote)return [...db.visits,...db.deals].filter(r=>r.mediaId&&(r.id===id||r.task===id)).map(r=><button type='button' key={r.id} onClick={()=>remote.download(r.mediaId)}>{r.attachment}</button>)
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
  const go = (page, f) => {
    if (page === 'Opportunities') setStage(f || 'Ready')
    if (page === 'Projects') setFilter(f || 'Open')
    if (page === 'Meetings') {
      select('')
      setMeetingView('Scheduled')
    }
    if (page === 'Earnings') {setPeriod(f==='Paid'||f==='Pending'?homePeriod:day().slice(0, 7));chooseEarn(f==='Paid'?1:0)}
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
  const group = t => taskGroup(t, day())
  const count = (f) => tasks.filter((t) => group(t) === f).length
  const available = leads.filter(
    (l) =>
      ['Interested', 'Negotiation'].includes(l.status) &&
      !db.deals.some((d) => d.lead === l.id && d.status !== 'Rejected'),
  )
  const month = day().slice(0, 7),
    wins = deals.filter((d) => successful(d) && d.paidAt.startsWith(month)).length
  const upcoming = meetings
    .filter((m) => ['Proposed', 'Confirmed'].includes(m.status))
    .sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time))
  const schedule = [
    ...tasks.filter((t) => t.date === day() && group(t) === 'Today'),
    ...upcoming.filter((m) => m.date === day()),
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
    const result=setDb({
      ...db,
      ...changes,
      history: [event, ...db.history],
      alerts: [
        { page, text: [me.name, salon(item.lead)?.name, message].filter(Boolean).join(' · ') },
        ...db.alerts,
      ],
    })
    if(remote)return result.then(()=>{show(null);return true}).catch(error=>{tell(error.message);return false})
    show(null)
    if(!remote)tell(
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
  async function submit(e, report) {
    e.preventDefault()
    const f = report ? {...report} : Object.fromEntries(new FormData(e.currentTarget))
    if (title === 'Conversion request' && documentFile) f.attachment = documentFile
    if (f.attachment) {
      if(remote && f.attachment.name){
        try{ f.mediaId=await remote.upload(f.attachment,title==='Visit report'?'visits':'quotes') }catch(error){tell(error.message);return false}
      }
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
      return save(
        {
          tasks: replace(db.tasks, { ...row, status: 'Completed' }),
          visits: [{ ...common, ...f, task: row.id, id: uid() }, ...db.visits],
          meetings: [...follow, ...db.meetings],
          leads: replace(db.leads, {
            ...lead,
            branches: +f.branches,
            status: ['No contact', 'Salon closed'].includes(f.outcome)
              ? lead.status : f.interest === 'Undecided' ? 'Contacted' : f.interest,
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
      if (db.deals.some(d => d.lead === common.lead && d.status !== 'Rejected')) {
        tell('This salon already has a quotation under review or an approved sale.')
        return
      }
      const deal = { ...common, ...f, price: CRM.price, status: 'Pending', id: row.id }
      const ok=await save(
        { deals: [deal, ...db.deals] },
        'Conversion submitted · Pending approval',
        'Conversions',
        deal,
      )
      if(ok!==false)setStage('Pending')
      return ok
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
      const ok=await save(
        { meetings: row.id ? replace(db.meetings, m) : [m, ...db.meetings] },
        (row.id ? 'Meeting rescheduled' : 'Demo scheduled') + ' · ' + m.date + ' ' + m.time,
        'Meetings',
        m,
      )
      if(ok!==false){
        select('')
        setMeetingView('Scheduled')
      }
      return ok
    }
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
              <p>{t.notes || t.instructions || l.notes || 'No instructions'}</p>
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
            {m.type} · {upcoming.includes(m) && m.date < day() ? 'Outcome due' : m.status}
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
  const demo = (
    <button className="pMain" onClick={() => open('Schedule demo')} disabled={!leads.length}>
      Schedule demo
    </button>
  )
  const stats = ['Today', 'Upcoming', 'Overdue', 'Completed']
  const { rows: periodRows, earned, received, pending, transfers } = statement(payments, period)
  const meetingRows = (meetingView === 'Scheduled' ? upcoming :
    meetings.filter(m => !upcoming.includes(m)).sort((a,b) => b.date.localeCompare(a.date)))
    .filter(m => !selected || m.date === selected)
  const alerts = [
    ...(db.alerts||[]).filter(x=>x.recipient===me.id&&x.text).map(x=>x.text),
    ...(me.notices || []),
    ...tasks
      .filter((t) => group(t) === 'Overdue' || t.status === 'Assigned')
      .map((t) => salon(t.lead).name + ' · ' + (overdue(t) ? 'Overdue' : 'New task')),
    ...upcoming.map((m) => salon(m.lead).name + ' · ' + m.date + ' ' + m.time),
    ...transfers.map(r => salon(r.lead).name + ' · Check payment of ' + money(r.transfer.amount)),
    ...deals.filter(d => d.status === 'Rejected').map(d => salon(d.lead).name + ' · Sale rejected'),
  ]
  const home = section === 'home'
  const currentTab = section === 'opportunities' ? 'home' : section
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
              <ThemeSwitch />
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
                aria-current={currentTab === label.toLowerCase() ? 'page' : undefined}
                onClick={() => go(label)}
              >
                {currentTab === label.toLowerCase() && <motion.i layoutId="partnerActive" />}
                <motion.span animate={{ scale: currentTab === label.toLowerCase() ? 1.08 : 1 }}>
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
                <Period value={homePeriod} change={changeHome}/>
                <Brief {...{tasks,go,stats,count}} period={homePeriod} wins={statement(payments,homePeriod).received} balance={statement(payments,homePeriod).pending}/>
                <div className="pQuick">
                  <button onClick={() => open('Schedule demo')} disabled={!leads.length}>
                    <CalendarPlus />Schedule demo
                  </button>
                  <button onClick={() => go('Opportunities')}>
                    <Target />My sales
                  </button>
                </div>
                {!!transfers.length && (
                  <button className="reminder" onClick={() => go('Earnings')}>
                    Check partner payments · {transfers.length} <ArrowRight />
                  </button>
                )}
                {upcoming.some(m => m.date < day()) && (
                  <button className="reminder" onClick={() => go('Meetings')}>
                    Past meetings need an outcome <ArrowRight />
                  </button>
                )}
                {count('Overdue') > 0 && (
                  <button className="reminder" onClick={() => go('Projects', 'Overdue')}>
                    {count('Overdue')} overdue {count('Overdue') === 1 ? 'task' : 'tasks'} · Review now{' '}
                    <ArrowRight />
                  </button>
                )}
                <div className="pColumns">
                  <div>
                    <div className="pLine">
                      <h2>Today’s schedule</h2>
                      <button onClick={() => go('Projects')}>
                        All tasks <ArrowRight />
                      </button>
                    </div>
                    {schedule.length ? (
                      <Cards rows={schedule} render={r => r.time ? meeting(r) : task(r)} />
                    ) : <div className="pCard">Nothing left on today’s schedule.</div>}
                  </div>
                  <div>
                    <div className="pLine">
                      <h2>Next meetings</h2>
                      <button onClick={() => go('Meetings')}>All meetings <ArrowRight /></button>
                    </div>
                    <Cards rows={upcoming.filter(m => m.date > day()).slice(0, 3)} render={meeting} />
                    {!!available.length && (
                      <button className="pRow" onClick={() => go('Opportunities')}>
                        Interested salons · {available.length} <ArrowRight />
                      </button>
                    )}
                  </div>
                </div>
              </>
            ) : section === 'projects' ? (
              <>
                <h1>Projects</h1>
                <ProjectBoard role="Partner" db={{...db,leads,tasks,meetings,payments,deals,visits:mine(db.visits)}} extra={({task})=>!remote?.project&&task&&states.slice(0,3).includes(task.status)&&<button className="pjBtn pjPrimary" onClick={()=>advance(task)}>{['Accept task','Start task','Report visit'][states.indexOf(task.status)]}</button>} remote={remote} openTask={({task,lead})=>open('Salon details',task||tasks.find(t=>t.lead===lead.id)||{lead:lead.id})}/>
                <details open={filter!=='Open'}><summary>Assignment history and filters</summary>
                <small>Tap a salon or swipe a card for details and actions.</small>
                <div className="pFilters">
                  <select
                    aria-label="Task status"
                    value={filter}
                    onChange={(e) => setFilter(e.target.value)}
                  >
                    {['Open', ...stats, 'Cancelled'].map((f) => (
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
                    rows={taskList(tasks, filter, day()).filter(t => !area || salon(t.lead).area === area)}
                    render={task}
                  />
                </div>
              </details></>
            ) : section === 'meetings' ? (
              <>
                <h1>Meetings</h1>
                {demo}
                <DateStrip {...{ meetings, selected, select }} />
                <Segmented label="Meetings" values={['Scheduled', 'History']} value={meetingView} change={setMeetingView} />
                <div className="pGrid">
                  <Cards rows={meetingRows} render={meeting} />
                </div>
              </>
            ) : section === 'opportunities' ? (
              <>
                <h1>My sales</h1>
                <p>{money(CRM.price)} per Salon CRM. Your {money(CRM.partner)} commission unlocks after full payment and Admin confirmation.</p>
                <Segmented label="Sales stage" values={['Ready', 'Pending', 'Paid', 'Rejected']} value={stage} change={setStage} />
                {stage === 'Ready' ? (
                  <>
                    <h2>Interested salons</h2>
                    <div className="pGrid">
                      <Cards
                        rows={available}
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
                ) : (
                  <>
                    <h2>Conversion requests</h2>
                    <div className="pGrid">
                      <Cards
                        rows={deals.filter(d => salesStage(d) === stage)}
                        render={(d) => (
                          <>
                            <div className="pLine">
                              <b>{salon(d.lead).name}</b>
                              <span
                                className={
                                  'pTag ' +
                                  (successful(d)
                                    ? 'done'
                                    : d.status === 'Rejected'
                                      ? 'urgent'
                                      : '')
                                }
                              >
                                {successful(d) ? 'Paid' : d.status === 'Approved' ? 'Awaiting payment' : d.status === 'Pending' ? 'Admin review' : d.status}
                              </span>
                            </div>
                            <p>
                              {money(d.price)} · {d.scope}
                            </p>
                            <small>
                              {dateText(d.created)} {d.reason} {d.attachment}
                            </small>
                            {attachment(d.id)}
                            {d.status==='Approved'&&<SharePayment remote={remote} sale={d} number={'91'+salon(d.lead).phone.replace(/\D/g,'').slice(-10)}/>}
                            {successful(d) && <small> · Paid {dateText(d.paidAt)}</small>}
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
                <Period value={period} change={setPeriod}/>
                <Balance key={period} period={period} earned={earned} received={received} pending={pending} rows={periodRows} />
                {!!transfers.length && (
                  <>
                    <h2>Confirm payments · All dates</h2>
                    <p>Confirm only after checking your bank account.</p>
                    <Cards rows={transfers} render={r => (
                      <>
                        <b>{salon(r.lead).name}</b>
                        <p>{dateText(r.transfer.date)} · {r.transfer.reference}</p>
                        <button className="pMain" onClick={() => open('Confirm payment', r)}>
                          Review {money(r.transfer.amount)}
                        </button>
                      </>
                    )} />
                  </>
                )}
                <div className="pLine">
                  <h2>Commission statement</h2>
                  <button onClick={()=>downloadStatement(periodRows,leads,period)}>Download statement</button>
                </div>
                <Tabs options={["Pending amount","Paid amount"]} value={earnTab} onChange={chooseEarn}/><p>Grouped by the date Admin confirmed full payment.</p>
                <Cards
                  rows={periodRows.filter(r=>earnTab?r.partnerPaid>0:r.partnerEligible>r.partnerPaid)}
                  render={(r) => (
                    <>
                      <div className="pLine">
                        <b>{salon(r.lead).name}</b>
                        {earnTab?money(r.partnerPaid)+" received":money(r.partnerEligible-r.partnerPaid)+" pending"}
                      </div>
                      <p>
                        {r.reversed
                          ? 'Reversed ' + money(r.reversed)
                          : r.lockReason || money(r.partnerEligible) + ' eligible'}{' '}
                        ·{' '}
                        {r.partnerPaid
                          ? (r.partnerReference || r.reference) + ' · ' + (r.partnerPaidAt || r.paidAt)
                          : r.created}
                      </p>
                    </>
                  )}
                />
                <PersonalFinance remote={remote}/>
              </>
            ) : (
              <>
                <h1>{me.name}</h1>
                {remote?.account}
                <div className="pLine profileMode">
                  Appearance <ThemeSwitch />
                </div>
                <p>
                  {me.email} · {me.phone}
                </p>
                <div className="pCard">
                  <button className="pRow" onClick={() => open('Profile & settings')}>
                    Edit profile & notifications <ArrowRight />
                  </button>
                  <SiteActions/>
                  <button className="pRow" onClick={() => open('Help & support')}>
                    <HelpCircle />Contact distributor <ArrowRight />
                  </button>
                </div>
                {!remote&&<>                <details className="pCard">
                  <summary>Preview options</summary>
                  <PreviewMenu />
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
                </details></>}
              </>
            )}
          </main>
          <p className="pNote">Times in IST</p>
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
                  {(row.notes || lead.notes) && <>
                    <h2>{tasks.includes(row) ? 'Instructions' : 'Notes'}</h2>
                    <p>{row.notes || lead.notes}</p>
                  </>}
                  {available.includes(lead) && (
                    <button className="pRow" onClick={() => open('Conversion request', { lead: lead.id, team: lead.team, id: uid() })}>
                      Request conversion <ArrowRight />
                    </button>
                  )}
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
              ) : title === 'Confirm payment' ? (
                <>
                  <h3>{lead.name} · {money(row.transfer.amount)}</h3>
                  <p>{dateText(row.transfer.date)} · Reference {row.transfer.reference}</p>
                  <button className="pMain" onClick={() => save(
                    { payments: replace(db.payments, confirmTransfer(row, day())) },
                    'Partner receipt confirmed', 'Earnings', row
                  )}>I received {money(row.transfer.amount)}</button>
                </>
              ) : resources[title] ? (
                <>
                  <p>{resources[title]}</p>
                  {title === 'Help & support' ? (
                    <a href={'mailto:' + db.profile.email}>
                      {db.profile.organization} · {db.profile.email}
                    </a>
                  ) : (
                    <a href={appUrl('/#gallery')} target="_blank" rel="noreferrer">Open CRM demos</a>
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
                      <Field name="price" label="Agreed quotation (₹)" type="number" defaultValue={CRM.price} readOnly />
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
                      <Field name="phone" label="Mobile" type="tel" readOnly={!!remote} optional defaultValue={me.phone} />
                      <Field name="email" label="Email" type="email" readOnly={!!remote} defaultValue={me.email} />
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
