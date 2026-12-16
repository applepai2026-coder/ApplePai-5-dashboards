import { appUrl } from '../../pwa'
import PreviewMenu from '../../components/PreviewMenu'
import { useState, useRef, useEffect, lazy, Suspense } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import {
  PanelLeft,
  ChevronDown,
  LayoutDashboard,
  ChartColumn,
  Inbox,
  Users,
  Building2,
  Contact,
  CodeXml,
  Store,
  TrendingUp,
  Folders,
  MapPin,
  Wallet,
  Receipt,
  Percent,
  Calculator,
  FileChartColumn,
  PanelsTopLeft,
  Bell,
  LockKeyhole,
  History,
  Settings,
  Menu,
  Search,
  X,
  Eye,
} from 'lucide-react'
import { day } from '../distributor/data'
import { load, persist, uid, people, by, queues } from './model'
import { Context, Form } from './ui'
import { Overview, Approvals } from './Overview'
import { Users as Directory, Teams, Leads, Sales, Projects } from './Operations'
import { Finance, Commissions, Expenses, Invoices } from './Finance'
import { CMS, Messages, Security, deliver } from './Platform'
import { LayoutGroup, MotionConfig, motion } from 'motion/react'
import { ThemeSwitch } from '../../components/ui'
import './admin.css'
const Distributor = lazy(() => import('../distributor/Distributor'))
const Partner = lazy(() => import('../partner/Partner'))
const Developer = lazy(() => import('../developer/Developer'))
const menu = [
  ['overview', 'Executive overview', LayoutDashboard, Overview, 'Command centre'],
  ['analytics', 'Business analytics', ChartColumn, Overview],
  ['approvals', 'Approvals', Inbox, Approvals],
  ['users', 'User management', Users, Directory, 'Business operations'],
  ['distributors', 'Distributors', Building2, Directory],
  ['partners', 'Marketing partners', Contact, Directory],
  ['developers', 'Developers', CodeXml, Directory],
  ['leads', 'Enquiries & leads', Store, Leads],
  ['sales', 'Sales & quotations', TrendingUp, Sales],
  ['projects', 'Project management', Folders, Projects],
  ['teams', 'Teams & territories', MapPin, Teams],
  ['finance', 'Finance overview', Wallet, Finance, 'Finance'],
  ['invoices', 'Invoices & payments', Receipt, Invoices],
  ['commissions', 'Commissions', Percent, Commissions],
  ['expenses', 'Expenses', Calculator, Expenses],
  ['reports', 'Financial reports', FileChartColumn, Finance],
  ['cms', 'Website CMS', PanelsTopLeft, CMS, 'Platform'],
  ['notifications', 'Notifications', Bell, Messages],
  ['credentials', 'Credential register', LockKeyhole, Security],
  ['logs', 'Audit & access logs', History, Security],
  ['settings', 'System settings', Settings, Security],
]
function Preview({ db, user, users, view, exit }) {
  const { s, d } = db
  let screen
  if (user.role === 'Partner') screen = <Partner preview={{ ...s, demoPartner: user.id }} />
  if (user.role === 'Developer')
    screen = (
      <Developer
        preview={{
          ...d,
          profile: { ...d.profile, ...user },
          projects: d.projects.filter((p) => p.developer === user.id),
        }}
      />
    )
  if (user.role === 'Distributor') {
    const teams = s.teams.filter((t) => t.distributor === user.id)
    const scoped = { ...s, teams, alerts: [], profile: { ...s.profile, ...user } }
    for (const k of ['partners', 'leads', 'tasks', 'meetings', 'deals', 'payments', 'history'])
      scoped[k] = s[k].filter((r) => by(teams, r.team))
    screen = <Distributor preview={scoped} />
  }
  return (
    <>
      <div className="acBanner" role="region" aria-label="Admin preview">
        <Eye />
        Read-only preview
        <select aria-label="Preview user" value={user.id} onChange={(e) => view(e.target.value)}>
          {users.map((u) => (
            <option key={u.id} value={u.id}>
              {u.role} · {u.name}
            </option>
          ))}
        </select>
        <button onClick={exit}>Exit preview</button>
      </div>
      <div className="acReadOnly" key={user.id} tabIndex={0} aria-label="Read-only dashboard">
        <Suspense fallback={<p role="status">Loading role preview…</p>}>
          <div inert={true}>{screen}</div>
        </Suspense>
      </div>
    </>
  )
}
function audit(db, text, access = false) {
  db.a.logs.unshift({
    id: uid(),
    actor: by(db.a.users, 'admin').name,
    date: day(),
    at: new Date().toLocaleString('en-IN'),
    text,
    access,
  })
}
export default function Admin() {
  const { page = 'overview', focus } = useParams(),
    navigate = useNavigate()
  const [saved, save] = useState(() => {
    const db = load()
    audit(db, 'Admin preview opened', true)
    deliver(db)
    persist(db)
    return db
  })
  const [config, set] = useState(null),
    [query, search] = useState(''),
    [drawer, open] = useState(false),
    [compact, collapse] = useState(false),
    [toast, tell] = useState(''),
    [error, fail] = useState('')
  const files = useRef(new Map()),
    searchBox = useRef(null),
    rail = useRef(null),
    trigger = useRef(null)
  const [folded, fold] = useState([])
  useEffect(() => {
    if (page === 'view' || config) return
    const shortcut = (e) => {
      if (
        !drawer &&
        !document.querySelector('dialog[open]') &&
        (e.ctrlKey || e.metaKey) &&
        e.key.toLowerCase() === 'k'
      ) {
        e.preventDefault()
        searchBox.current?.focus()
        searchBox.current?.select()
      }
    }
    document.addEventListener('keydown', shortcut)
    return () => document.removeEventListener('keydown', shortcut)
  }, [drawer, page, config])
  useEffect(() => {
    if (!drawer) return
    const media = matchMedia('(min-width:931px)')
    const reset = () => open(false)
    media.addEventListener('change', reset)
    const node = rail.current.querySelector('[aria-current]') || rail.current.querySelector('a')
    node.focus()
    return () => {
      media.removeEventListener('change', reset)
      trigger.current?.focus({ preventScroll: true })
    }
  }, [drawer])
  const groups = menu.filter((m) => m[4]).map((row) => row[4])
  const groupFor = (slug) =>
    menu
      .slice(0, menu.findIndex((m) => m[0] === slug) + 1)
      .reverse()
      .find((m) => m[4])?.[4]
  useEffect(() => {
    fold((prev) => prev.filter((x) => x !== groupFor(page)))
  }, [page])
  function navigateResults(e) {
    if (!query) return
    const rows = [searchBox.current, ...e.currentTarget.querySelectorAll('button')]
    const index = rows.indexOf(e.target)
    if (e.key === 'Enter' && index === 0) {
      e.preventDefault()
      rows[1]?.click()
    }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      rows[(index + rows.length + (e.key === 'ArrowDown' ? 1 : -1)) % rows.length].focus()
    }
  }
  // Form actions edit a snapshot. Publish it only after validation and storage succeed.
  const db = structuredClone(saved),
    users = people(db),
    { a, s, d } = db
  const [, title, , Page] = menu.find((m) => m[0] === page) || menu[0]
  const count = queues(db).reduce((n, q) => n + q[2].length, 0)
  const candidates = users.filter((u) => u.role !== 'Admin' && u.status === 'Active')
  useEffect(() => {
    if (toast) {
      const id = setTimeout(() => tell(''), 2800)
      return () => clearTimeout(id)
    }
  }, [toast])
  useEffect(() => {
    open(false)
    set(null)
    search('')
    fail('')
  }, [page, focus])
  useEffect(() => {
    if (config || !saved.a.messages.some((m) => m.status === 'Scheduled')) return
    const timer = setInterval(() => {
      const next = structuredClone(saved)
      if (deliver(next)) {
        try {
          persist(next)
          save(next)
        } catch (err) {
          fail(err.message)
        }
      }
    }, 5000)
    return () => clearInterval(timer)
  }, [saved, config])
  function go(slug, id) {
    searchBox.current?.blur()
    navigate('/admin/' + slug + (id ? '/' + encodeURIComponent(id) : ''))
    search('')
    open(false)
  }
  let reviewNote = ''
  let submitting = false
  function form(title, fields, action, button) {
    const review = a.settings.approval === 'Manual review with note' && title.startsWith('Approve')
    set({
      title,
      fields: review ? [...fields, ['review', 'Review note', 'textarea']] : fields,
      action: (values, data) => {
        submitting = true
        reviewNote = values.review || ''
        return action(values, data)
      },
      button,
    })
  }
  function commit(text, apply, access = false) {
    if (
      !submitting &&
      a.settings.approval === 'Manual review with note' &&
      /^(Expense approved|Payment verified)| · (Completed|Active)$/.test(text)
    ) {
      form('Approve change', [], () => commit(text, apply, access))
      return
    }
    try {
      apply()
      deliver(db)
      audit(db, reviewNote ? text + ' · ' + reviewNote : text, access)
      persist(db)
      save(structuredClone(db))
      tell(text)
      fail('')
    } catch (e) {
      if (submitting) throw e
      fail(e.message)
    }
  }
  function view(id) {
    commit('Read-only preview · ' + by(users, id).name, () => {}, true)
    go('view', id)
  }
  const user = by(candidates, focus)
  if (page === 'view' && user)
    return (
      <Preview
        {...{ db, user, users: candidates, view }}
        exit={() => {
          commit('Exited preview · ' + user.name, () => {}, true)
          go('overview')
        }}
      />
    )
  function match(r, extra = '') {
    return (
      (!focus || r.id === focus) &&
      (!query ||
        [...Object.values(r), typeof extra === 'string' ? extra : '']
          .join(' ')
          .toLowerCase()
          .includes(query.toLowerCase()))
    )
  }
  const results = [
    ...menu.map(([slug, name]) => ({ slug, name })),
    ...[
      [users, 'users'],
      [s.leads, 'leads'],
      [d.projects, 'projects'],
      [a.enquiries, 'leads'],
      [s.teams, 'teams'],
      [a.expenses, 'expenses'],
      [s.deals, 'sales'],
    ].flatMap(([rows, slug]) =>
      rows.map((r) => ({
        slug,
        id: r.id,
        name: r.name || r.salon || r.vendor || by(s.leads, r.lead)?.name,
        info: r.email || r.owner || r.scope,
      })),
    ),
  ]
    .filter((x) => [x.name, x.id, x.info].join(' ').toLowerCase().includes(query.toLowerCase()))
    .slice(0, 7)
  return (
    <MotionConfig reducedMotion="user" transition={{ type: 'spring', stiffness: 430, damping: 36 }}>
      <LayoutGroup id="admin">
        <Context.Provider
          value={{ db, page, focus, people: users, count, commit, view, go, form, match, files }}
        >
          <div
            className={
              'adminApp ' +
              (drawer ? 'acOpen ' : '') +
              (compact ? 'acCompact ' : '') +
              (a.settings.density === 'Compact' ? 'acDense' : '')
            }
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                search('')
                open(false)
              }
            }}
          >
            {drawer && (
              <button className="acShade" onClick={() => open(false)} aria-label="Close navigation" />
            )}
            <aside ref={rail} aria-label="Admin navigation">
              <Link className="acBrand" onClick={() => open(false)} to="/admin">
                <img src="/mark.svg" alt="" width="30" height="30" />
                <span>ApplePai</span>
              </Link>
              {groups.map((group) => (
                <section key={group} data-folded={folded.includes(group)}>
                  <button
                    className="acGroup"
                    aria-expanded={!folded.includes(group)}
                    onClick={() =>
                      fold((prev) =>
                        prev.includes(group) ? prev.filter((g) => g !== group) : [...prev, group],
                      )
                    }
                  >
                    {group}
                    <ChevronDown />
                  </button>
                  {menu
                    .filter((m) => groupFor(m[0]) === group)
                    .map(([slug, label, Icon]) => (
                      <div key={slug}>
                        <button
                          title={label}
                          aria-label={label}
                          aria-current={page === slug ? 'page' : undefined}
                          onClick={() => go(slug)}
                        >
                          {page === slug && <motion.i layoutId="rail" className="acPill" />}
                          <Icon />
                          <span>{label}</span>
                          {slug === 'approvals' && <em>{count}</em>}
                        </button>
                      </div>
                    ))}
                </section>
              ))}
              <div className="acIdentity">
                <b>{by(a.users, 'admin').name}</b>
                <p>Founder & Super Admin</p>
                <PreviewMenu />
                <Link to={appUrl('/login')}>Sign-in preview</Link>
              </div>
            </aside>
            <div className="acMain" inert={drawer || undefined}>
              <div className="acTop">
                <button
                  ref={trigger}
                  aria-label="Menu"
                  onClick={() =>
                    window.matchMedia('(max-width: 930px)').matches ? open(true) : collapse(!compact)
                  }
                >
                  <Menu className="acPhone" />
                  <PanelLeft className="acDesktop" />
                </button>
                <b>Admin console</b>
                <div
                  className="acSearch"
                  onKeyDown={navigateResults}
                  onBlur={(e) => {
                    if (!e.currentTarget.contains(e.relatedTarget)) search('')
                  }}
                >
                  <Search />
                  <input
                    ref={searchBox}
                    type="search"
                    aria-keyshortcuts="Control+k Meta+k"
                    placeholder="Global search"
                    aria-label="Global search"
                    value={query}
                    onChange={(e) => search(e.target.value)}
                  />
                  <kbd>Ctrl K</kbd>
                  {query && (
                    <div className="acResults">
                      {results.length
                        ? results.map((r) => (
                            <button key={r.slug + r.id} onClick={() => go(r.slug, r.id)}>
                              {r.name}
                              <small>{r.slug}</small>
                            </button>
                          ))
                        : 'No results'}
                    </div>
                  )}
                </div>
                <ThemeSwitch />
                <button aria-label="Approval inbox" onClick={() => go('approvals')}>
                  <Bell />
                  <em>{count}</em>
                </button>
                <button className="acAvatar" aria-label="Admin settings" onClick={() => go('settings')}>
                  {by(a.users, 'admin')
                    .name.split(' ')
                    .slice(0, 2)
                    .map((s) => s[0])
                    .join('')}
                </button>
              </div>
              <main className="acBody" data-page={page} key={page}>
                <div className="acCrumb">
                  <Link to="/admin">{groupFor(page) || 'Command centre'}</Link> / {title}
                </div>
                {!['overview', 'analytics'].includes(page) && <h1>{title}</h1>}
                {focus && (
                  <div className="acActions">
                    <button className="acBtn" onClick={() => go(page)}>
                      Show all records <X />
                    </button>
                  </div>
                )}
                {error && <p role="alert">{error}</p>}
                <Page key={page + (page === 'sales' ? '' : focus)} />
                <p className="acFoot">ApplePai Admin · Interactive preview · Data stays in this tab</p>
              </main>
            </div>
            <div
              className="acBottom"
              role="navigation"
              aria-label="Admin shortcuts"
              inert={drawer || undefined}
            >
              {[0, 2, 3, 9, 11].map((n, i) => {
                const [slug, , Icon] = menu[n]
                return (
                  <button
                    key={slug}
                    aria-current={page === slug ? 'page' : undefined}
                    onClick={() => go(slug)}
                  >
                    <Icon />
                    {page === slug && <motion.i layoutId="bottom" className="acPill" />}
                    {['Home', 'Approvals', 'Users', 'Projects', 'Finance'][i]}
                  </button>
                )
              })}
            </div>
            {config && <Form config={config} close={() => set(null)} />}
            {toast && (
              <div role="status" className="acToast">
                {toast}
              </div>
            )}
          </div>
        </Context.Provider>
      </LayoutGroup>
    </MotionConfig>
  )
}
