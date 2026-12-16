import { appUrl } from '../../pwa'
import PreviewMenu from '../../components/PreviewMenu'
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
  Inbox,
  Folders,
  ListChecks,
  Clock,
  Images,
  LockKeyhole,
  Send,
  IndianRupee,
  Receipt,
  Bell,
  Settings,
  CircleHelp,
  Menu,
  Search,
  PanelLeft,
  ArrowRight,
  LayoutGrid,
  Table2,
  X,
} from 'lucide-react'
import { day, dateText, money } from '../distributor/data'
import { initial, storageKey, tabs, statuses, working, late, month, progress } from './model'
import Workspace, { path, ProjectCard, Badge } from './Workspace'
import './developer.css'

const menu = [
  ['Development', 'Overview', LayoutDashboard, 'overview'],
  ['', 'Project inbox', Inbox, 'inbox'],
  ['', 'My projects', Folders, 'projects'],
  ['', 'Milestones', ListChecks, 'milestones'],
  ['', 'Deadlines', Clock, 'deadlines'],
  ['Delivery', 'Project assets', Images, 'assets'],
  ['', 'Credentials vault', LockKeyhole, 'credentials'],
  ['', 'Submissions', Send, 'submission'],
  ['Finance', 'My earnings', IndianRupee, 'earnings'],
  ['', 'Transactions', Receipt, 'transactions'],
  ['Account', 'Notifications', Bell, 'notifications'],
  ['', 'Settings', Settings, 'settings'],
  ['', 'Support', CircleHelp, 'support'],
]
const root = '/developer/'
const byDate = (a, b) => b.date.localeCompare(a.date) || (b.time || 0) - (a.time || 0)
const total = (rows) => rows.reduce((n, p) => n + p.fee, 0)
function Earnings({ projects, compact = false }) {
  const [spot, select] = useState(4)
  const approved = projects.filter((p) => p.status === 'Completed' && p.payment !== 'Reversed')
  const eligible = approved.filter((p) => ['Eligible', 'Received'].includes(p.payment))
  const amounts = {
    'Approved earnings': total(approved),
    'Eligible earnings': total(eligible),
    'Pending payment': eligible.reduce(
      (n, p) => n + (p.payment === 'Eligible' ? p.fee - (p.partial || 0) : 0),
      0,
    ),
    Received: eligible.reduce((n, p) => n + (p.payment === 'Received' ? p.fee : p.partial || 0), 0),
    Reversed: total(projects.filter((p) => p.payment === 'Reversed')),
    'Estimated fees': total(
      projects.filter((p) => p.payment === 'Estimated' && p.status !== 'Cancelled'),
    ),
  }
  const months = [-4, -3, -2, -1, 0].map((i) => ({
    label: new Date(month(i) + '-01').toLocaleDateString('en-IN', { month: 'short' }),
    amount: total(
      approved.filter((p) =>
        p.transactions.some((t) => t.status === 'Approved' && t.date.startsWith(month(i))),
      ),
    ),
  }))
  return (
    <div className={'dvBox dvFinance ' + (compact ? 'dvMini' : '')}>
      {!compact && (
        <div className="dvWallet">
          <div className="dvLine">
            Approved earnings <IndianRupee />
          </div>
          <Counter currency value={amounts['Approved earnings']} />
          <div>
            {money(amounts.Received)} received · {money(amounts['Pending payment'])} pending
          </div>
        </div>
      )}
      <div>
        {Object.entries(amounts)
          .filter(([k]) => !compact || ['Received', 'Pending payment', 'Estimated fees'].includes(k))
          .map(([k, v]) => (
            <div className="dvLine dvRule" key={k}>
              {k}
              <b>{money(v)}</b>
            </div>
          ))}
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
    </div>
  )
}
export default function Developer({ preview }) {
  const [db, setDb] = useState(preview || initial),
    [collapsed, toggle] = useState(false),
    [drawer, open] = useState(false),
    [query, search] = useState(''),
    [filter, choose] = useState('All'),
    [table, view] = useState(false),
    [toast, tell] = useState('')
  const files = useRef(new Map()),
    drafts = useRef(new Map()),
    searchField = useRef(null),
    trigger = useRef(null),
    rail = useRef(null)
  const [order, sort] = useState('Default'),
    [priority, prioritize] = useState(''),
    [unreadOnly, limit] = useState(false)
  const [ledger, setLedger] = useState('')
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
  const { section = 'overview', id, tab = 'overview' } = useParams(),
    go = useNavigate()
  const users = preview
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
  const heading = menu.find((m) => m[3] === section)?.[1] || 'Overview'
  const project = projects.find((p) => p.id === id)
  const current = tabs.find((t) => t.toLowerCase() === tab) || 'Overview'
  useEffect(() => {
    if (!preview)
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
    setDb((prev) => ({
      ...prev,
      projects: prev.projects.map((v) =>
        v.id === p.id ? { ...v, ...patch, events: [event, ...v.events] } : v,
      ),
    }))
    tell(text)
  }
  function accept(p) {
    commit(p, { status: 'In progress' }, 'Assignment acknowledged')
    go(path(p))
  }
  function visit(slug, f = 'All') {
    open(false)
    search('')
    choose(f)
    prioritize('')
    go(root + slug)
  }
  const events = projects
    .flatMap((p) => p.events.map((e, i) => ({ ...e, p, key: p.id + '-' + (p.events.length - i) })))
    .sort(byDate)
  const unread = events.filter((e) => !db.read.includes(e.key))
  const transactions = projects.flatMap((p) => p.transactions.map((t) => ({ ...t, p }))).sort(byDate)
  const deadlines = projects
    .filter((p) => working(p) || p.status === statuses[0])
    .flatMap((p) => p.steps.filter((s) => !s.done).map((s) => ({ ...s, p })))
    .sort((a, b) => a.due.localeCompare(b.due))
  const monthly = total(
    projects.filter(
      (p) =>
        p.payment !== 'Reversed' &&
        p.transactions.some((t) => t.status === 'Approved' && t.date.startsWith(month())),
    ),
  )
  const incoming = projects.filter((p) => p.status === statuses[0]).length
  const list = projects.filter(
    (p) =>
      (!priority || p.priority === priority) &&
      (filter === 'All' ||
        filter === p.status ||
        (filter === 'Active' && working(p)) ||
        (filter === 'Overdue' && late(p))) &&
      [p.id, p.name, p.scope, p.city, p.priority]
        .join(' ')
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
  )
  if (order === 'Deadline') list.sort((a, b) => a.due.localeCompare(b.due))
  if (order === 'Progress') list.sort((a, b) => progress(b) - progress(a))
  if (order === 'Project fee') list.sort((a, b) => b.fee - a.fee)
  const cards = (rows) => (
    <div className="dvGrid">
      {rows.map((p) => (
        <ProjectCard key={p.id} {...{ p, accept }} />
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
  const destination = tabs.find((t) => t.toLowerCase() === section)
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

            {menu.map(([group, label, Icon, slug]) => (
              <div key={slug}>
                {group && <small>{group}</small>}
                <button
                  title={label}
                  aria-label={label}
                  aria-current={section === slug ? 'page' : undefined}
                  onClick={() => visit(slug)}
                >
                  {section === slug && <motion.i className="dvSelection" layoutId="developerRail" />}
                  <Icon />
                  <span>{label}</span>
                  {slug === 'inbox' && incoming > 0 && <em>{incoming}</em>}
                </button>
              </div>
            ))}
            <div className="dvAccount">
              <b>{profile.name}</b>
              <p>{profile.role}</p>
              <PreviewMenu />
              <Link to={appUrl('/login')}>Exit preview</Link>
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
                    if (section !== 'inbox') {
                      prioritize('')
                      choose('All')
                      go(root + 'inbox')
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
                <Workspace key={id} p={project} tab={current} {...{ commit, accept, files, drafts }} />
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
                  <OverviewStats {...{ projects, monthly, deadlines, visit }} />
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
                        <h2>Next deadlines</h2>
                        <button className="dvLink" onClick={() => visit('deadlines')}>
                          View all <ArrowRight />
                        </button>
                      </div>
                      {deadlinesView(deadlines.filter((s) => s.due >= day()).slice(0, 4))}
                    </section>
                    <section>
                      <h2>Recent activity</h2>
                      {activity(events.slice(0, 5))}
                    </section>
                    <section>
                      <h2>Earnings summary</h2>
                      <Earnings projects={projects} compact />
                    </section>
                  </div>
                </>
              ) : (
                <>
                  <h1>{heading}</h1>
                  {['inbox', 'projects'].includes(section) ? (
                    <>
                      <div className="dvLine dvTools">
                        <select
                          aria-label="Project status"
                          value={filter}
                          onChange={(e) => choose(e.target.value)}
                        >
                          {['All', ...statuses, 'Overdue', 'Active'].map((f) => (
                            <option key={f} value={f}>
                              {f === 'All' ? 'All statuses' : f}
                            </option>
                          ))}
                        </select>
                        <select
                          aria-label="Priority"
                          value={priority}
                          onChange={(e) => prioritize(e.target.value)}
                        >
                          <option value="">All priorities</option>
                          {['High', 'Medium', 'Low'].map((v) => (
                            <option key={v}>{v}</option>
                          ))}
                        </select>
                        <select
                          aria-label="Sort by"
                          value={order}
                          onChange={(e) => sort(e.target.value)}
                        >
                          {['Default', 'Deadline', 'Progress', 'Project fee'].map((s) => (
                            <option key={s} value={s}>
                              {s === 'Default' ? 'Sort by' : s}
                            </option>
                          ))}
                        </select>
                        <small>
                          {list.length} {list.length === 1 ? 'project' : 'projects'}
                        </small>
                        <Segmented
                          label="Project view"
                          values={['Cards', 'Table']}
                          icons={[LayoutGrid, Table2]}
                          value={table ? 'Table' : 'Cards'}
                          change={(v) => view(v === 'Table')}
                        />
                      </div>
                      {!list.length ? (
                        <p>
                          No matching projects.{' '}
                          <button className="dvLink" onClick={() => visit(section)}>
                            Clear filters
                          </button>
                        </p>
                      ) : table ? (
                        <div className="dvBox dvScroll">
                          <table>
                            <thead>
                              <tr>
                                {[
                                  'Project',
                                  'Status',
                                  'Priority',
                                  'Progress',
                                  'Deadline',
                                  'Fee',
                                  'Action',
                                ].map((t) => (
                                  <th key={t}>{t}</th>
                                ))}
                              </tr>
                            </thead>
                            <tbody>
                              {list.map((p) => (
                                <tr key={p.id}>
                                  <td>
                                    <Link to={path(p)}>{p.name}</Link>
                                  </td>
                                  <td>
                                    <Badge p={p} />
                                  </td>
                                  <td>{p.priority}</td>
                                  <td>{progress(p)}%</td>
                                  <td>{dateText(p.due)}</td>
                                  <td>{money(p.fee)}</td>
                                  <td>
                                    {p.status === statuses[0] ? (
                                      <button className="dvBtn" onClick={() => accept(p)}>
                                        Accept project
                                      </button>
                                    ) : (
                                      <Link to={path(p)}>Open</Link>
                                    )}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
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
                  ) : section === 'transactions' ? (
                    <div className="dvBox">
                      <select
                        aria-label="Payment status"
                        value={ledger}
                        onChange={(e) => setLedger(e.target.value)}
                      >
                        <option value="">All transactions</option>
                        {[...new Set(transactions.map((t) => t.status))].map((s) => (
                          <option key={s}>{s}</option>
                        ))}
                      </select>
                      {!transactions.length && <p>No transactions yet.</p>}
                      {transactions
                        .filter((t) => !ledger || ledger === t.status)
                        .map((t, i) => (
                          <Link
                            className="dvLine dvRule"
                            key={t.p.id + t.status + (t.reference || '') + i}
                            to={path(t.p, 'Earnings')}
                          >
                            <div>
                              <b>{t.p.name}</b>
                              <p>
                                {dateText(t.date)} · {t.p.id}
                              </p>
                            </div>
                            <span>
                              {t.status} · {money(t.amount ?? t.p.fee)} {t.reference}
                            </span>
                          </Link>
                        ))}
                    </div>
                  ) : section === 'settings' ? (
                    <form
                      className="dvBox"
                      onSubmit={(e) => {
                        e.preventDefault()
                        const f = Object.fromEntries(new FormData(e.currentTarget))
                        const values = { ...f, available: !!f.available, notify: !!f.notify }
                        setDb(
                          currentId === 'dev'
                            ? { ...db, profile: values }
                            : { ...db, profiles: { ...db.profiles, [currentId]: values } },
                        )
                        tell('Profile updated')
                      }}
                    >
                      <div className="dvLine">
                        <h3>Developer profile</h3>
                        <span className="dvTag">{profile.role}</span>
                      </div>
                      {users.length > 1 && (
                        <label>
                          Preview account
                          <select
                            value={currentId}
                            onChange={(e) => {
                              setDb({ ...db, selectedDeveloper: e.target.value })
                              visit('overview')
                            }}
                          >
                            {users.map((u) => (
                              <option key={u.id} value={u.id}>
                                {u.name}
                              </option>
                            ))}
                          </select>
                        </label>
                      )}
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
                    </form>
                  ) : section === 'support' ? (
                    <>
                      <form
                        className="dvBox"
                        onSubmit={(e) => {
                          e.preventDefault()
                          setDb({
                            ...db,
                            tickets: [e.currentTarget.elements.issue.value, ...db.tickets],
                          })
                          e.currentTarget.reset()
                          tell('Preview request saved')
                        }}
                      >
                        <h3>Developer support</h3>
                        <p>
                          Report project blockers under Milestones. For other issues, save a preview
                          request here. Leave out passwords and keys.
                        </p>
                        <label>
                          Issue
                          <textarea name="issue" required />
                        </label>
                        <button className="dvPrimary">Save preview request</button>
                      </form>
                      {db.tickets.map((s, i) => (
                        <p className="dvBox" key={i}>
                          {s} · Open
                        </p>
                      ))}
                    </>
                  ) : (
                    destination && (
                      <>
                        {section === 'earnings' && (
                          <>
                            <Earnings projects={projects} />
                            <h2>Project fees</h2>
                          </>
                        )}
                        <div className="dvBox">
                          {!projects.length && <p>No projects assigned yet.</p>}
                          {projects.map((p) => (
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
                                  ? money(p.fee)
                                  : section === 'milestones'
                                    ? progress(p) + '%'
                                    : section === 'submission'
                                      ? p.deliveries.length + ' deliveries'
                                      : section === 'assets'
                                        ? p.assets.length + ' uploads'
                                        : p.credentials.length + ' credentials'}{' '}
                                →
                              </span>
                            </Link>
                          ))}
                        </div>
                      </>
                    )
                  )}
                </>
              )}
              <p className="dvNote">
                Developer preview · Sample projects · Changes stay in this browser tab
              </p>
            </div>
          </div>
          <div
            className="dvBottom"
            role="navigation"
            aria-label="Developer shortcuts"
            inert={drawer || undefined}
          >
            {[0, 1, 3, 8, 11].map((n, i) => {
              const [, , Icon, slug] = menu[n]
              return (
                <button
                  key={slug}
                  aria-current={
                    section === slug || (slug === 'inbox' && section === 'projects') ? 'page' : undefined
                  }
                  onClick={() => visit(slug)}
                >
                  <Icon />
                  {(section === slug || (slug === 'inbox' && section === 'projects')) && (
                    <motion.i className="dvSelection" layoutId="devBottom" />
                  )}
                  {['Home', 'Inbox', 'Milestones', 'Earnings', 'Profile'][i]}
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
