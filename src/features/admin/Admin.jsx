import {Settlement} from './Settlement'
import Handovers from '../Handovers'
import {checkpoint} from './formSave'
import PreviewStorage from './PreviewStorage'
import PreviewMenu from '../../components/PreviewMenu'
import { useState, useRef, useEffect, useLayoutEffect, lazy, Suspense } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import {
  PanelLeft,
  LayoutDashboard,
  Inbox,
  Users,
  Folders,
  Wallet,
  Bell,
  Menu,
  Search,
  X,
  Eye,
  Ellipsis, Bug, LockKeyhole, Settings,
} from 'lucide-react'
import { day } from '../distributor/data'
import { load, persist, uid, people, by, queues } from './model'
import { Context, Form, Tabs } from './ui'
import { SalonOwners, useOwners } from './OwnerDesk'
import { Overview, Approvals, ProjectTools, More } from './Overview'
import { Users as Directory, Teams, Leads, Sales, Projects } from './Operations'
import { Finance, Commissions, Expenses, Invoices } from './Finance'
import { CMS, Messages, Security, deliver } from './Platform'
import { LayoutGroup, MotionConfig, motion } from 'motion/react'
import { ThemeSwitch } from '../../components/ui'
import './admin.css'
import './home.css'
const Distributor = lazy(() => import('../distributor/Distributor'))
const Partner = lazy(() => import('../partner/Partner'))
const Developer = lazy(() => import('../developer/Developer'))
const menu = [
  ['overview', 'Home', LayoutDashboard],
  ['projects', 'Projects', Folders],
  ['users', 'People', Users],
  ['finance', 'Finance', Wallet],
  ['more', 'More', Ellipsis],
  ['approvals', 'Approvals', Inbox],
  ['bugs', 'Bugs', Bug],
  ['credentials', 'Credentials', LockKeyhole],
  ['owners','Salon owners',Users],
  ['settings', 'Settings', Settings],
]
const areas = {
  sells:{sells:['Sales',Settlement]},pending:{pending:['Pending',Settlement]},
  owners:{owners:['Salon owners',SalonOwners]},
  more: { more: ['More', More] },
  bugs: { bugs: ['Bugs', ProjectTools] },
  credentials: { credentials: ['Credentials', ProjectTools] },
  overview: { overview: ['Overview', Overview] },
  approvals: { approvals: ['Approvals', Approvals] },
  users: { users: ['Accounts', Directory], teams: ['Teams & territories', Teams] },
  sales: { sales: ['Pipeline', Sales], leads: ['Enquiries & leads', Leads] },
  projects: { projects: ['All projects', Projects] },
  finance: {
    finance: ['Overview', Finance], invoices: ['Invoices', Invoices],
    commissions: ['Payouts', Commissions], expenses: ['Expenses', Expenses],
  },
  settings: {
    settings: ['Settings', Security], logs: ['Logs', Security],
    notifications: ['Messages', Messages],
  },
}
const aliases = { distributors: 'users', partners: 'users', developers: 'users', reports: 'finance', analytics: 'overview' }
const routes = Object.entries(areas).flatMap(([area, pages]) =>
  Object.entries(pages).map(([slug, [name, Page]]) => ({ area, slug, name, Page })))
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
export default function Admin({remote}) {
  const { page = 'overview', focus } = useParams(),
    navigate = useNavigate()
  const [local, save] = useState(() => {
    if(remote)return null
    const db = load()
    audit(db, 'Admin preview opened', true)
    deliver(db)
    persist(db)
    return db
  })
  const saved = remote?.data || local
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
  const route = routes.find(r => r.slug === (aliases[page] || page)) || routes[0]
  const { area, Page } = route
  const mobileArea = area === 'sales' ? 'projects' : menu.slice(0,4).some(([id])=>id===area) ? area : 'more'
  const title = ['sells','pending'].includes(area)?route.name:menu.find(([slug]) => slug === area)?.[1] || (area==='sales'?'Sales records':'Settings')
  const sections = Object.entries(areas[area])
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
  const directory=useOwners(remote)
  const inboxKey='applepai-sales-seen-'+(remote?.me.id||'admin')
  const [seen,markSeen]=useState(()=>localStorage.getItem(inboxKey)||'')
  const news=s.alerts.filter(x=>x.sale&&x.recipient===(remote?.me.id||'admin')&&x.at>seen)
  const latestNotice=news.reduce((time,x)=>x.at>time?x.at:time,seen)
  useEffect(()=>{
    if(page==='approvals'&&latestNotice>seen){
      markSeen(latestNotice)
      localStorage.setItem(inboxKey,latestNotice)
    }
  },[page,inboxKey,latestNotice,seen])
  const count = directory.owners.filter(o=>o.plan&&!o.approved_at||o.confirmed_at&&!o.verified_at||o.needs_quote).length + d.projects.flatMap(p=>p.bugs||[]).filter(b=>(b.ownerTicket||b.fixedAt)&&!b.closedAt).length + queues(db).reduce((n, q) => n + q[2].length, 0)
  const candidates = users.filter((u) => u.role !== 'Admin' && u.status === 'Active')
  useEffect(() => {
    if (toast) {
      const id = setTimeout(() => tell(''), 2800)
      return () => clearTimeout(id)
    }
  }, [toast])
  useLayoutEffect(() => {
    open(false)
    set(null)
    search('')
    fail('')
    window.scrollTo({ top: 0, behavior: 'instant' })
  }, [page, focus])
  useEffect(() => {
    if ((remote && !remote.practice) || config || !saved.a.messages.some((m) => m.status === 'Scheduled')) return
    const timer = setInterval(() => {
      const next = structuredClone(saved)
      if (deliver(next, !!remote)) {
        if(remote){remote.save(next).catch(e=>fail(e.message));return}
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
    if(submitting){destination=[slug,id];return}
    searchBox.current?.blur()
    navigate('/admin/' + slug + (id ? '/' + encodeURIComponent(id) : ''))
    search('')
    open(false)
  }
  let reviewNote = ''
  let submitting = false
  let pendingSave, destination
  function form(title, fields, action, button) {
    const review = a.settings.approval === 'Manual review with note' && title.startsWith('Approve')
    set({
      title,
      fields: review ? [...fields, ['review', 'Review note', 'textarea']] : fields,
      action: async (values, data) => {
        submitting = true
        pendingSave=null
        destination=null
        reviewNote = values.review || ''
        const restore=checkpoint(db)
        try{
          await action(values, data)
          // Some form actions initiate a commit without returning its promise.
          await pendingSave
        }catch(error){
          restore()
          throw error
        }finally{
          submitting=false
          reviewNote=''
        }
        if(destination)go(...destination)
      },
      button,
    })
  }
  function commit(text, apply, access = false) {
    if (
      !submitting &&
      a.settings.approval === 'Manual review with note' &&
      /^(Expense approved|Payment verified|Project marked paid)| · (Completed|Active)$/.test(text)
    ) {
      form('Approve change', [], () => commit(text, apply, access))
      return
    }
    try {
      apply()
      if(!remote||remote.practice)deliver(db, !!remote)
      audit(db, reviewNote ? text + ' · ' + reviewNote : text, access)
      if(remote)db.a.logs[0].actor=remote.me.name
      if(remote){
        const saving=remote.save(db).then(()=>{fail('');tell(text)}).catch(e=>{fail(e.message);if(submitting)throw e})
        if(submitting)pendingSave=saving
        return saving
      }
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
    if(remote)return remote.inspect(id)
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
    ...routes.map(({ slug, name, area }) => ({
      slug, name: slug === 'users' ? 'People' : slug === 'finance' ? 'Finance reports' : name,
      info: slug === 'commissions' ? 'commissions developer fees' : area,
    })),
    ...[
      [users, 'users'],
      [s.leads, 'projects?lead='],
      [d.projects, 'projects'],
      [a.enquiries, 'projects?enquiry='],
      [s.teams, 'teams'],
      [a.expenses, 'expenses'],
      [s.deals, 'projects?deal='],
    ].flatMap(([rows, slug]) =>
      rows.map((r) => ({
        slug,
        id: r.id,
        name: r.salon || r.name || r.vendor || by(s.leads, r.lead)?.name,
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
          value={{ directory, db, page, focus, people: users, count, commit, view, go, form, match, files, remote, tell }}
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
              <section>
                {menu.filter(([slug])=>slug!=='more').map(([slug, label, Icon]) => (
                  <div key={slug}>
                    <button title={label} aria-label={label}
                      aria-current={(area==='sales'?'projects':area) === slug ? 'page' : undefined}
                      onClick={() => go(slug)}>
                      {(area==='sales'?'projects':area) === slug && <motion.i layoutId="rail" className="acPill" />}
                      <Icon />
                      <span>{label}</span>
                      {slug === 'approvals' && count > 0 && <em>{count+news.length}</em>}
                    </button>
                  </div>
                ))}
              </section>
              <div className="acIdentity">
                <b>{remote?.me.name || by(a.users, 'admin')?.name || 'Admin'}</b>
                <p>Founder & Super Admin</p>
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
                <b>ApplePai Admin</b>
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
                    placeholder="Search"
                    aria-label="Global search"
                    value={query}
                    onChange={(e) => search(e.target.value)}
                  />
                  <kbd>Ctrl K</kbd>
                  {query && (
                    <div className="acResults">
                      {results.length
                        ? results.map((r) => (
                            <button key={r.slug + r.id} onClick={() => r.slug.endsWith('=') ? go(r.slug+encodeURIComponent(r.id)) : go(r.slug, r.id)}>
                              {r.name}
                              <small>{r.slug.split('?')[0]}</small>
                            </button>
                          ))
                        : 'No results'}
                    </div>
                  )}
                </div>
                <ThemeSwitch />
                <button aria-label="Approval inbox" onClick={() => go('approvals')}>
                  <Bell />
                  <em>{count+news.length}</em>
                </button>
                <button className="acAvatar" aria-label="Admin settings" onClick={() => go('settings')}>
                  {(remote?.me.name || by(a.users, 'admin')?.name || 'Admin').split(' ')
                    .slice(0, 2)
                    .map((s) => s[0])
                    .join('')}
                </button>
              </div>
              <main className={'acBody'+(area==='finance'?' afDesk':['users','settings','more'].includes(area)?' apdDesk':'')} data-page={page} key={page}>
                {area !== 'overview' && <h1>{title}</h1>}
                {page==='settings'&&remote?.account}
                {sections.length > 1 && (
                  <div className="acSections">
                    <Tabs options={sections.map(([, [name]]) => name)} value={route.name}
                      set={name => go(sections.find(([, [label]]) => label === name)[0])} />
                  </div>
                )}
                {focus && area!=='projects' && (
                  <div className="acActions">
                    <button className="acBtn" onClick={() => go(page)}>
                      Show all records <X />
                    </button>
                  </div>
                )}
                {error && <p role="alert">{error}</p>}
                 {['overview','projects','notifications'].includes(page)&&<Handovers remote={remote} expanded={page!=='overview'}/>}
                <Page key={page + (focus || '')} />
                {page === 'settings' && remote?.previewStorage && <PreviewStorage request={remote.previewStorage} />}
                {page === 'settings' && <details className="acCard"><summary>Preview options</summary><PreviewMenu /></details>}
                <p className="acFoot">ApplePai Admin</p>
              </main>
            </div>
            <div
              className="acBottom"
              role="navigation"
              aria-label="Admin shortcuts"
              inert={drawer || undefined}
            >
              {menu.slice(0,5).map(([slug, label, Icon]) => {
                return (
                  <button
                    key={slug}
                    aria-current={mobileArea === slug ? 'page' : undefined}
                    onClick={() => go(slug)}
                  >
                    <Icon />
                    {mobileArea === slug && <motion.i layoutId="bottom" className="acPill" />}
                    {label}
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
