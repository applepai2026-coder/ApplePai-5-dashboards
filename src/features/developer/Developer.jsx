import {exportRows} from '../financeRules'
import {PersonalFinance} from '../PersonalFinance'
import { load } from '../admin/model'
import { CRM } from '../business'
import {InstallButton} from '../../components/Install'
import {Period,Tabs,MoneyCard} from '../ProjectUI'
import '@fontsource-variable/inter'
import { MotionConfig, motion, LayoutGroup } from 'motion/react'
import { ThemeSwitch } from '../../components/ui'
import { Segmented } from '../../components/Controls'
import { OverviewStats, NextSteps, Due, CalendarStamp, Counter, Emblem } from './DashboardUI'
import '../../components/adl.css'
import { useState, useRef, useEffect } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import {
  LayoutDashboard,
  Folders,
  Clock,
  LockKeyhole,
  IndianRupee,
  Bell,
  Menu,
  Search,
  PanelLeft,
  ArrowRight,
  X,
} from 'lucide-react'
import { day, dateText, money } from '../distributor/data'
import { storageKey, statuses, working, late, month, projectTab, developerSection, feeSummary, projectOrder } from './model'
import Workspace, { path, ProjectCard } from './Workspace'
import './developer.css'

const menu = [
  ['Overview', LayoutDashboard, 'overview'],
  ['My projects', Folders, 'projects'],
  ['Deadlines', Clock, 'deadlines'],
  ['Credentials', LockKeyhole, 'credentials'],
  ['Earnings', IndianRupee, 'earnings'],
]
const root = '/developer/'
const byDate = (a, b) => b.date.localeCompare(a.date) || (b.time || 0) - (a.time || 0)
const total = (rows) => rows.reduce((n, p) => n + p.fee, 0)
function Earnings({ projects }) {
  const [spot, select] = useState(4)
  const [period,setPeriod]=useState(day().slice(0,7)),[all,toggle]=useState(true)
  const { approved } = feeSummary(projects)
  const date=p=>p.transactions.find(t=>t.status==='Approved')?.date||''
  const rows=approved.filter(p=>all||date(p).startsWith(period))
  const {earned,received,pending}=feeSummary(rows)
  const download=()=>exportRows('Developer-'+(all?'All':period),[['Project','Approval date','INR','Received','Pending'],...rows.map(p=>{
    const balance=feeSummary([p])
    return [p.name,date(p),p.fee,balance.received,balance.pending]
  })])
  const months = [-4, -3, -2, -1, 0].map((i) => ({
    label: new Date(month(i) + '-01').toLocaleDateString('en-IN', { month: 'short' }),
    amount: total(
      approved.filter((p) =>
        p.transactions.some((t) => t.status === 'Approved' && t.date.startsWith(month(i))),
      ),
    ),
  }))
  return (
    <><div className="pjActions"><button onClick={()=>toggle(!all)}>{all?'Filter by approval date':'All dates'}</button>
      {!all&&<Period value={period} change={setPeriod}/>}<button disabled={!rows.length} onClick={download}>Download statement</button>
    </div>
    <div className="dvBox dvFinance">
      <div className="dvWallet">
        <div className="dvLine">Approved earnings <IndianRupee /></div>
        <Counter currency value={earned} />
        <div>{money(received)} received · {money(pending)} pending</div>
      </div>
      <section className="dvChart">
        <div className="dvLine">
          <h3>Monthly approvals</h3>
          <span aria-live="polite">
            {months[spot].label} · {money(months[spot].amount)}
          </span>
        </div>
        <div className="dvBars">
          {months.map((m, i) => (
            <button
              key={m.label}
              aria-label={m.label + ' ' + money(m.amount)}
              aria-pressed={spot === i}
              onPointerEnter={() => select(i)}
              onClick={() => select(i)}
              onFocus={() => select(i)}
            >
              <motion.i
                animate={{ height: 5 + (98 * m.amount) / Math.max(1, ...months.map((x) => x.amount)) }}
              />
              {m.label}
            </button>
          ))}
        </div>
      </section>
    </div></>
  )
}
export default function Developer({ preview, remote }) {
  const [local, change] = useState(remote?.data || preview || (() => load().d)),
    db=remote?.data||local, setDb=remote?(value)=>remote.save(typeof value==='function'?value(db):value).then(()=>true).catch(e=>{tell(e.message);return false}):change,
    [collapsed, toggle] = useState(false),
    [drawer, open] = useState(false),
    [query, search] = useState(''),
    [filter, choose] = useState('All'), [range,period]=useState(day().slice(0,7)),[slide,slideTo]=useState(0),
    [toast, tell] = useState('')
  const files = useRef(new Map()),
    drafts = useRef(new Map()),
    searchField = useRef(null),
    trigger = useRef(null),
    rail = useRef(null)
  const [unreadOnly, limit] = useState(false)
  useEffect(() => {
    if (preview) return
    const shortcut = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k' && !drawer) {
        e.preventDefault()
        searchField.current?.focus()
        searchField.current?.select()
      }
    }
    document.addEventListener('keydown', shortcut)
    return () => document.removeEventListener('keydown', shortcut)
  }, [preview, drawer])
  useEffect(() => {
    if (!drawer) return
    const media = matchMedia('(min-width:901px)')
    const reset = () => open(false)
    media.addEventListener('change', reset)
    rail.current.querySelector('[aria-current]')?.focus()
    return () => {
      media.removeEventListener('change', reset)
      trigger.current?.focus({ preventScroll: true })
    }
  }, [drawer])
  const { section: route = 'overview', id, tab = 'overview' } = useParams(),
    go = useNavigate()
  const section = developerSection(route)
  const users = remote?[remote.me]:preview
    ? []
    : (JSON.parse(sessionStorage.getItem('applepai-admin-v1') || '{}').users || []).filter(
        (u) => u.role === 'Developer' && u.status === 'Active',
      )
  const account =
    users.find((u) => u.id === db.selectedDeveloper) || users.find((u) => u.id === 'dev') || users[0]
  const currentId = account?.id || 'dev'
  const profile =
    currentId === 'dev'
      ? db.profile
      : { ...account, role: 'Developer', available: true, notify: true, ...db.profiles?.[currentId] }
  const projects = preview
    ? db.projects
    : db.projects.filter((p) => (p.developer || 'dev') === currentId)
  const heading = menu.find(m => m[2] === section)?.[0] ||
    ({ settings: 'Profile', notifications: 'Notifications' }[section] || 'Overview')
  const project = projects.find((p) => p.id === id)
  const current = projectTab(tab)
  useEffect(() => {
    if (!preview && !remote)
      try {
        sessionStorage.setItem(storageKey, JSON.stringify(db))
      } catch {
        tell('Storage unavailable. Changes last until refresh.')
      }
  }, [db])
  useEffect(() => {
    const map = files.current
    return () => map.forEach((url) => URL.revokeObjectURL(url))
  }, [])
  useEffect(() => {
    open(false)
    if (!preview) {
      document.title = (project ? project.name + ' · ' + current : heading) + ' · ApplePai Developer'
      window.scrollTo({ top: 0, behavior: 'instant' })
    }
  }, [section, id, tab])
  useEffect(() => {
    if (toast) {
      const t = setTimeout(() => tell(''), 2300)
      return () => clearTimeout(t)
    }
  }, [toast])
  function commit(p, patch, text) {
    const event = { date: day(), time: Date.now(), text }
    const result=setDb((prev) => ({
      ...prev,
      projects: prev.projects.map((v) =>
        v.id === p.id ? { ...v, ...patch, events: [event, ...v.events] } : v,
      ),
    }))
    if(!remote)tell(text)
    return result
  }
  async function accept(p) {
    if(await commit(p, { status: 'In progress' }, 'Assignment acknowledged')===false)return
    go(path(p))
  }
  function visit(slug, f = 'All') {
    open(false)
    search('')
    choose(f)

    go(root + slug)
  }
  const events = projects
    .flatMap((p) => p.events.map((e, i) => ({ ...e, p, key: p.id + '-' + (p.events.length - i) })))
    .sort(byDate)
  const unread = events.filter((e) => !db.read.includes(e.key))
  const deadlines = projects
    .filter((p) => working(p) || p.status === statuses[0])
    .flatMap((p) => p.steps.filter((s) => !s.done && s.owner === 'You').map((s) => ({ ...s, p })))
    .sort((a, b) => a.due.localeCompare(b.due))
  const selectedProjects=projects.filter(p=>(p.assignedAt||p.created||p.due||'').startsWith(range))
  const earnings=feeSummary(projects.filter(p=>p.transactions.some(t=>t.status==='Approved'&&t.date.startsWith(range))))
  const filters=['New assignment','Active','Submitted','Completed','Cancelled']
  const incoming = projects.filter((p) => p.status === statuses[0]).length
  const list = projects.filter(
    (p) =>
      (filter === 'All' ||
        filter === p.status ||
        (filter === 'Active' && working(p)) ||
        (filter === 'Overdue' && late(p))) &&
      [p.id, p.name, p.scope, p.city, p.priority]
        .join(' ')
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
  )
  list.sort(projectOrder)
  const shortcut = { assets: 'Assets', milestones: 'Milestones', submission: 'Submission' }[route]
  const cards = (rows) => (
    <div className="dvGrid">
      {rows.map((p) => (
        <ProjectCard key={p.id} {...{ p, accept, shortcut }} />
      ))}
    </div>
  )
  function deadlinesView(rows) {
    return (
      <div className="dvBox">
        {rows.length === 0 && 'All caught up.'}
        {rows.map((s) => (
          <Link key={s.p.id + s.title} to={path(s.p, 'Milestones')} className="dvLine dvRule dvDeadline">
            <CalendarStamp date={s.due} />
            <div>
              <b>{s.title}</b>
              <p>
                {s.p.name} · {s.owner}
              </p>
            </div>
            <Due due={s.due} />
          </Link>
        ))}
      </div>
    )
  }
  function activity(rows) {
    return (
      <div className="dvBox">
        {!rows.length && <p>No updates here.</p>}
        {rows.map((e) => (
          <Link
            className="dvLine dvRule dvEvent"
            data-read={db.read.includes(e.key)}
            key={e.key}
            to={path(e.p, 'Activity')}
            onClick={() => setDb({ ...db, read: [...db.read, e.key] })}
          >
            <div>
              <b>{e.p.name}</b>
              <p>{e.text}</p>
            </div>
            <small>
              {dateText(e.date)} {db.read.includes(e.key) ? '' : ' •'}
            </small>
          </Link>
        ))}
      </div>
    )
  }
  const name = profile.name.split(' ')[0]
  const hour = new Date(Date.now() + 19800000).getUTCHours()
  const destination = section === 'earnings' ? 'Earnings' : 'Credentials'
  return (
    <MotionConfig reducedMotion="user" transition={{ type: 'spring', stiffness: 430, damping: 36 }}>
      <LayoutGroup id="dev">
        <div
          className={'devApp ' + (collapsed ? 'dvCompact ' : '') + (drawer ? 'dvOpen' : '')}
          onKeyDown={(e) => {
            if (e.key === 'Escape') open(false)
          }}
        >
          {drawer && (
            <button className="dvShade" aria-label="Close navigation" onClick={() => open(false)} />
          )}
          <aside ref={rail} aria-label="Developer navigation">
            <Link className="dvBrand" to={root} onClick={() => open(false)}>
              <img src="/mark.svg" width="30" height="30" alt="" />
              <span>ApplePai</span>
            </Link>

            {menu.map(([label, Icon, slug]) => (
              <div key={slug}>
                <button
                  title={label}
                  aria-label={label}
                  aria-current={section === slug ? 'page' : undefined}
                  onClick={() => visit(slug)}
                >
                  {section === slug && <motion.i className="dvSelection" layoutId="developerRail" />}
                  <Icon />
                  <span>{label}</span>
                  {slug === 'projects' && incoming > 0 && <em>{incoming}</em>}
                </button>
              </div>
            ))}
            {!preview&&<InstallButton/>}<div className="dvAccount">
              <b>{profile.name}</b>
              <p>{profile.role}</p>
            </div>
          </aside>
          <div className="dvMain" inert={drawer || undefined}>
            <div className="dvTop">
              <button
                ref={trigger}
                aria-label="Menu"
                onClick={() =>
                  window.matchMedia('(max-width: 900px)').matches ? open(true) : toggle(!collapsed)
                }
              >
                <Menu className="dvMobileIcon" />
                <PanelLeft className="dvDesktopIcon" />
              </button>
              <b>Developer workspace</b>
              <label>
                <Search />
                <input
                  ref={searchField}
                  type="search"
                  placeholder="Search projects"
                  aria-label="Search projects"
                  value={query}
                  onChange={(e) => {
                    search(e.target.value)
                    if (section !== 'projects' || id) {

                      choose('All')
                      go(root + 'projects')
                    }
                  }}
                />
                {!query && (
                  <span className="dvShortHint" aria-hidden="true">
                    Search
                  </span>
                )}
                <kbd>Ctrl K</kbd>
              </label>
              <ThemeSwitch />
              <button aria-label="Notifications" onClick={() => visit('notifications')}>
                <Bell />
                {profile.notify && unread.length > 0 && <i />}
              </button>
              <button
                className="dvAvatar"
                aria-label="Developer profile"
                onClick={() => visit('settings')}
              >
                {profile.name
                  .split(' ')
                  .map((n) => n[0])
                  .slice(0, 2)}
              </button>
            </div>
            <div className="dvContent" key={section + (id || '')}>
              {section==='settings'&&remote?.account}
              <div className="dvTrail">
                <Link to={root}>Workspace</Link> /{' '}
                {project ? (
                  <>
                    <Link to={root + 'projects'}>My projects</Link> / {project.id}
                  </>
                ) : (
                  heading
                )}
              </div>
              {project ? (
                <Workspace remote={remote} detail={tab} key={id} p={project} tab={current} {...{ commit, accept, files, drafts }} />
              ) : heading === 'Overview' ? (
                <>
                  <div className="dvLine">
                    <div>
                      <h1>
                        Good {hour < 12 ? 'morning' : hour < 17 ? 'afternoon' : 'evening'}, {name}
                      </h1>
                      <p>
                        {new Date(day() + 'T12:00').toLocaleDateString('en-IN', {
                          weekday: 'long',
                          day: 'numeric',
                          month: 'long',
                          year: 'numeric',
                        })}
                      </p>
                    </div>
                    <button
                      className="dvAvailability"
                      data-available={profile.available}
                      onClick={() => visit('settings')}
                    >
                      <i /> {profile.available ? 'Available for projects' : 'Unavailable'}
                    </button>
                  </div>
                  <Period value={range} change={period}/>
                  <OverviewStats projects={selectedProjects} monthly={earnings.earned} deadlines={deadlines.filter(d=>d.due.startsWith(range))} visit={visit}
                    slide={slide} slideTo={slideTo}
                    earningsCard={<MoneyCard labels={['Total earnings','Pending amount','Paid amount']} values={[earnings.earned,earnings.pending,earnings.received]}/>}/>
                  <div className="dvGrid dvFocus">
                    <section>
                      <div className="dvLine">
                        <h2>Active development</h2>
                        <button className="dvLink" onClick={() => visit('projects')}>
                          My projects <ArrowRight />
                        </button>
                      </div>
                      <NextSteps projects={projects} />
                    </section>
                    <section>
                      <div className="dvLine">
                        <h2>Milestone deadlines</h2>
                        <button className="dvLink" onClick={() => visit('deadlines')}>
                          View all <ArrowRight />
                        </button>
                      </div>
                      {deadlinesView(deadlines.slice(0, 4))}
                    </section>
                  </div>
                </>
              ) : (
                <>
                  <h1>{heading}</h1>
                  {section === 'projects' ? (
                    <>
                      <div className="dvLine dvTools">
                        <Tabs options={['New assignments','In progress','Submitted','Completed','Cancelled']} value={filters.indexOf(filter)} onChange={i=>choose(filters[i]===filter?'All':filters[i])}/>
                        <small>{list.length} {list.length === 1 ? 'project' : 'projects'}</small>
                      </div>
                      {!list.length ? (
                        <p>
                          No matching projects.{' '}
                          <button className="dvLink" onClick={() => visit(section)}>
                            Clear filters
                          </button>
                        </p>
                      ) : (
                        cards(list)
                      )}
                    </>
                  ) : section === 'deadlines' ? (
                    deadlinesView(deadlines)
                  ) : section === 'notifications' ? (
                    <>
                      <button
                        className="dvBtn"
                        onClick={() => setDb({ ...db, read: events.map((e) => e.key) })}
                      >
                        Mark all as read ({unread.length})
                      </button>
                      {db.notices
                        ?.filter((n) => (n.developer || 'dev') === currentId)
                        .map((n) => (
                          <div className="dvBox" key={n.id}>
                            {n.date} · {n.text}
                          </div>
                        ))}
                      <Segmented
                        label="Notification filter"
                        values={['All', 'Unread']}
                        value={unreadOnly ? 'Unread' : 'All'}
                        change={(v) => limit(v === 'Unread')}
                      />
                      {activity(unreadOnly ? unread : events)}
                    </>
                  ) : section === 'settings' ? (
                    <form
                      className="dvBox"
                      onSubmit={async (e) => {
                        e.preventDefault()
                        const f = Object.fromEntries(new FormData(e.currentTarget))
                        const values = { ...f, available: !!f.available, notify: !!f.notify }
                        const ok=await setDb(
                          currentId === 'dev'
                            ? { ...db, profile: values }
                            : { ...db, profiles: { ...db.profiles, [currentId]: values } },
                        )
                        if(ok!==false)tell('Profile updated')
                      }}
                    >
                      <div className="dvLine">
                        <h3>Developer profile</h3>
                        <span className="dvTag">{profile.role}</span>
                      </div>
                      {['name', 'email', 'role'].map((k) => (
                        <label key={k}>
                          {k === 'name' ? 'Full name' : k === 'role' ? 'Specialty' : 'Email'}
                          <input
                            name={k}
                            type={k === 'email' ? 'email' : 'text'}
                            required
                            defaultValue={profile[k]}
                          />
                        </label>
                      ))}
                      <label className="dvCheck">
                        <input type="checkbox" name="available" defaultChecked={profile.available} />
                        Available for projects
                      </label>
                      <label className="dvCheck">
                        <input type="checkbox" name="notify" defaultChecked={profile.notify} />
                        Notification badge
                      </label>
                      <button className="dvPrimary">Save settings</button>
                      <details className="dvRule" open={route === 'support'}>
                        <summary>Help & support</summary>
                        <p>Report a blocker under the project’s Milestones tab. Admin replies appear there. For payment queries, share the project ID and payment reference with Admin.</p>
                        {db.tickets?.map((ticket, i) => <p key={i}>{ticket}</p>)}
                      </details>
                      </form>
                  ) : (
                      <>
                        {section === 'earnings' && (
                          <>
                            <Earnings projects={projects} />
                            <PersonalFinance remote={remote}/>
                            <h2>Project fees</h2>
                            <p>{money(CRM.developer)} per project after Admin approves delivery. Open a project for payment references.</p>
                          </>
                        )}
                        <div className="dvBox">
                          {!projects.length && <p>No projects assigned yet.</p>}
                          {projects.slice().sort(projectOrder).map((p) => (
                            <Link
                              className="dvLine dvRule dvDirectory"
                              key={p.id}
                              to={path(p, destination)}
                            >
                              <Emblem p={p} />
                              <div>
                                <b>{p.name}</b>
                                <p>
                                  {p.id} ·{' '}
                                  {section === 'earnings' && p.status !== 'Cancelled'
                                    ? p.payment
                                    : p.status}
                                </p>
                              </div>
                              <span>
                                {section === 'earnings'
                                  ? p.status === 'Cancelled' ? 'No fee' : money(p.fee)
                                  : remote?'Secure submission':p.credentials.length + ' credentials'}{' '}
                                →
                              </span>
                            </Link>
                          ))}
                        </div>
                      </>
                  )}
                </>
              )}
              <p className="dvNote">
                ApplePai Developer
              </p>
            </div>
          </div>
          <div
            className="dvBottom"
            role="navigation"
            aria-label="Developer shortcuts"
            inert={drawer || undefined}
          >
            {menu.map(([, Icon, slug], i) => {
              return (
                <button
                  key={slug}
                  aria-current={
                    section === slug ? 'page' : undefined
                  }
                  onClick={() => visit(slug)}
                >
                  <Icon />
                  {(section === slug) && (
                    <motion.i className="dvSelection" layoutId="devBottom" />
                  )}
                  {['Home', 'Projects', 'Deadlines', 'Credentials', 'Earnings'][i]}
                </button>
              )
            })}
          </div>
          {toast && (
            <div role="status" className="dvToast">
              {toast}
              <button aria-label="Dismiss" onClick={() => tell('')}>
                <X />
              </button>
            </div>
          )}
        </div>
      </LayoutGroup>
    </MotionConfig>
  )
}
