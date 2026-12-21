import {exportRows} from '../financeRules'
import { headerOffset } from '../tabOffsets'
import { load } from '../admin/model'
import { CRM } from '../business'
import {InstallButton} from '../../components/Install'
import {Period,Tabs,MoneyCard,VaultPanel} from '../ProjectUI'
import '@fontsource-variable/inter'
import { MotionConfig, motion, LayoutGroup } from 'motion/react'
import { ThemeSwitch } from '../../components/ui'
import { Segmented } from '../../components/Controls'
import { OverviewStats, Counter } from './DashboardUI'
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
  X,
} from 'lucide-react'
import { day, dateText, money } from '../distributor/data'
import { storageKey, statuses, working, late, approvalDate, earningsReport, projectTab, developerSection, feeSummary, projectOrder } from './model'
import Workspace, { path, ProjectCard } from './Workspace'
import {BugLink,Bugs} from './Bugs'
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
function Proof({transfer,remote}) {
  const [url,setUrl]=useState(''),[busy,wait]=useState(false),[error,fail]=useState(false)
  async function show(){
    wait(true)
    fail(false)
    try { setUrl(await remote.proof(transfer.mediaId)) }
    catch { fail(true) }
    finally { wait(false) }
  }
  return <div className="dvRule">
    <div className="dvLine"><b>{money(transfer.amount)}</b>{dateText(transfer.date)}</div>
    <p>{transfer.reference}</p>
    {transfer.mediaId && remote?.proof ? <>
      <button className="dvBtn" disabled={busy} onClick={()=>url?setUrl(''):show()}>{busy?'Loading screenshot':url?'Hide screenshot':'View payment screenshot'}</button>
      {url&&<img className="dvProof" alt="Payment screenshot" src={url} referrerPolicy="no-referrer" onError={()=>{setUrl('');fail(true)}}/>}
      {error&&<p role="alert">Preview unavailable. <button className="dvLink" onClick={()=>remote.download(transfer.mediaId)}>Download proof</button></p>}
    </>:<small>No screenshot attached</small>}
  </div>
}

function Deadlines({projects}){
  const [tab,pick]=useState(0)
  const rows=projects.filter(p=>tab?p.status==='Submitted':working(p)).sort((a,b)=>a.due.localeCompare(b.due))
  return <>
    <div className="dvSticky"><Tabs options={['In progress projects','Submitted projects']} value={tab} onChange={pick}/></div>
    {!rows.length&&<p className="dvBox">No projects in this view.</p>}
    <div className="dvGrid">{rows.map(p=>{
      const submitted=p.deliveries[0]?.date
      const days=(Date.parse(submitted?.slice(0,10))-Date.parse(p.due))/86400000
      return <Link key={p.id} className="dvBox dvDeadline" to={path(p,tab?'Submission':'Milestones')}>
        <small>{p.id}</small><h3>{p.name}</h3>
        <strong className={late(p)?'dvRed':''}>Due {dateText(p.due)}</strong>
        {tab===1&&<div className="dvRule">{submitted&&dateText(submitted)}
          <b className={!Number.isFinite(days)?'':days>0?'dvRed':'dvGood'}>
            {!Number.isFinite(days)?'Submission date unavailable':days>0?'Submitted '+days+' day'+(days===1?'':'s')+' late':days===0?'Submitted on deadline':'Submitted before deadline'}
          </b></div>}
      </Link>
    })}</div>
  </>
}

function Analytics({bars,period}) {
  const [spot,select]=useState(null)
  const peak=Math.max(...bars.map(b=>b.earned),0)
  const active=bars[spot]||bars.find(b=>b.earned===peak)
  const group=period.length===4?'Month':period.length===7?'Day range':'Project'
  return <section className="dvChart" aria-label="Earnings analytics">
    <div className="dvLine"><h3>Analytics</h3><small>{group} · {period}</small></div>
    {!peak?<p>No approvals in this period.</p>:<>
      <div className="dvLegendKey"><span>Paid</span><span>Pending</span></div>
      <div className="dvPlot">
        {bars.map((bar,index)=><button key={index} type="button" aria-pressed={bar===active}
          aria-label={bar.label+', paid '+money(bar.received)+', pending '+money(bar.pending)}
          onClick={()=>select(index)} onFocus={()=>select(index)} onPointerEnter={()=>select(index)}>
          <div className="dvColumn">
            <motion.i initial={false} animate={{height:100*bar.pending/peak+'%'}}/>
            <motion.i initial={false} animate={{height:100*bar.received/peak+'%'}}/>
          </div>
          {period.length===10?'#'+(index+1):bar.label}
        </button>)}
      </div>
      <div className="dvReading" aria-live="polite">
        <b>{active.label} · {money(active.earned)}</b>
        <small>{money(active.received)} paid · {money(active.pending)} pending</small>
      </div>
    </>}
  </section>
}

function Earnings({ projects, remote, transfers=[], testing }) {
  const [period,setPeriod]=useState(day().slice(0,7)),[tab,pick]=useState(0)
  const {rows,earned,received,pending,bars}=earningsReport(projects,period)
  const download=()=>exportRows((testing?'Test-Developer-':'Developer-')+period,[['Project','Approval date','INR','Paid','Pending'],...rows.map(p=>{
    const balance=feeSummary([p])
    return [p.name,approvalDate(p),p.fee,balance.received,balance.pending]
  })])
  return (
    <>
    <p>Complete project and earn {money(CRM.developer)} per project</p>
    <Period value={period} change={setPeriod}/>
    <div className="dvBox dvFinance">
      <div className="dvWallet">
        <div className="dvLine">Approved earnings <IndianRupee /></div>
        <Counter currency value={earned} />
        <div>{money(received)} Paid · {money(pending)} pending</div>
      </div>
      <Analytics key={period} period={period} bars={bars}/>
    </div>
    <div className="dvLine dvContacts"><small>By delivery approval date</small><button className="dvBtn" disabled={!rows.length} onClick={download}>Download statement</button></div>
    <div className="dvSticky"><Tabs options={['Pending payments','Paid payments']} value={tab} onChange={pick}/></div>
    {!(tab?received:pending)&&<p className="dvBox">No {tab?'paid':'pending'} payments for this period.</p>}
    <div className="dvGrid">{rows.map(p=>{
      const balance=feeSummary([p])
      const amount=tab?balance.received:balance.pending
      const receipts=transfers.filter(t=>t.item===p.id&&t.amount>0)
      return amount>0&&<article key={p.id} className="dvBox dvDeadline">
        <small>{p.id} · {dateText(approvalDate(p))}</small>
        <h3><Link to={path(p,'Earnings')}>{p.name}</Link></h3>
        <strong className={tab?'dvGood':''}>{money(amount)} {tab?'paid':'pending'}</strong>
        {tab===1&&(receipts.length?receipts.map(t=><Proof key={t.id} transfer={t} remote={remote}/>):<p>No screenshot attached</p>)}
      </article>
    })}</div></>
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
  const liveProjects = preview
    ? db.projects
    : db.projects.filter((p) => (p.developer || 'dev') === currentId)
  const [examples,showExamples]=useState(null)
  const available=remote&&db.exampleProjects?.length>0
  const testing=available&&['overview','projects','earnings'].includes(section)&&(examples??!liveProjects.length)
  const projects=testing?db.exampleProjects:liveProjects
  const reports=liveProjects.flatMap(project=>(project.bugs||[])
    .filter(bug=>bug.fixedAt||project.status!=='Cancelled')
    .map(bug=>({bug,project})))
  const heading = menu.find(m => m[2] === section)?.[0] ||
    ({ bugs:'Bugs', settings: 'Profile', notifications: 'Notifications' }[section] || 'Overview')
  const project = projects.find((p) => p.id === id)
  const current = projectTab(tab)==='Credentials' && project?.status!=='Submitted'?'Overview':projectTab(tab)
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
  async function commit(p, patch, text) {
    const event = { date: day(), time: Date.now(), text }
    const result=setDb((prev) => ({
      ...prev,
      projects: prev.projects.map((v) =>
        v.id === p.id ? { ...v, ...patch, events: [event, ...v.events] } : v,
      ),
    }))
    if(!remote)tell(text)
    const saved=await result
    if(saved!==false&&patch.status==='Submitted')visit('projects','Submitted')
    return saved
  }
  async function accept(p) {
    if(await commit(p, { status: 'In progress' }, 'Assignment acknowledged')===false)return
    if(id)go(path(p,'Milestones'))
    else {choose('Active');search('')}
  }
  function visit(slug, f = 'All') {
    open(false)
    search('')
    if(['Pending','Paid'].includes(f)){choose('Completed');payTab(Number(f==='Paid'))}
    else choose(f)

    go(root + slug)
  }
  const events = liveProjects
    .flatMap((p) => p.events.map((e, i) => ({ ...e, p, key: p.id + '-' + (p.events.length - i) })))
    .sort(byDate)
  const unread = events.filter((e) => !db.read.includes(e.key))
  const selectedProjects=projects.filter(p=>(p.assignedAt||p.created||p.due||'').startsWith(range))
  const earnings=feeSummary(projects.filter(p=>p.transactions.some(t=>t.status==='Approved'&&t.date.startsWith(range))))
  const filters=['New assignment','Active','Submitted','Completed','Cancelled']
  const [paid,payTab]=useState(()=>Number(!projects.some(p=>p.status==='Completed'&&p.payment!=='Received')))
  const active=filter==='All'&&!query?(filters.find(f=>projects.some(p=>f==='Active'?working(p):p.status===f))||filters[0]):filter
  const list = projects.filter(p=>
      (active==='All'||active===p.status||(active==='Active'&&working(p))) &&
      (active!=='Completed'||(p.payment==='Received')===Boolean(paid)) &&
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
        <ProjectCard adminPhone={db.adminPhone} key={p.id} {...{ p, accept, shortcut }} />
      ))}
    </div>
  )
  const board=<>
    <div className="dvSticky">
      <Tabs options={['New assignments','In progress','Submitted','Completed','Cancelled']} value={filters.indexOf(active)} onChange={i=>choose(filters[i])}/>
      {active==='Completed'&&<Tabs options={['Payment pending projects','Paid projects']} value={paid} onChange={payTab}/>}
    </div>
    {list.length?cards(list):<p className="dvBox">No matching projects in this view.</p>}
  </>
  const submitted=projects.filter(p=>p.status==='Submitted')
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
  const incoming=liveProjects.filter(p=>p.status==='New assignment').length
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
            <div className="dvTop" ref={headerOffset}>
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
                    choose('All')
                    if (section !== 'projects' || id) {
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
              {available&&!project&&['overview','projects','earnings'].includes(section)&&<div className="dvExample">
                <small>{testing?'Test data · No real payouts':'Live projects'}</small>
                <button className="dvLink" onClick={()=>{showExamples(!testing);choose('All');payTab(0);search('')}}>{testing?'Show live data':'Show test data'}</button>
              </div>}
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
                  <div className="dvPeriodRow">
                    <Period value={range} change={period}/>
                    <BugLink count={reports.filter(({bug})=>!bug.fixedAt).length}/>
                  </div>
                  <OverviewStats projects={selectedProjects} visit={visit}
                    slide={slide} slideTo={slideTo}
                    earningsCard={<MoneyCard labels={['Total earnings','Pending amount','Paid amount']} values={[earnings.earned,earnings.pending,earnings.received]}/>}/>
                  {board}
                </>
              ) : (
                <>
                  <h1>{heading}</h1>
                  {section === 'bugs' ? <Bugs reports={reports} remote={remote}/> : section === 'projects' ? board : section === 'deadlines' ? (
                    <Deadlines projects={projects}/>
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
                  ) : section==='earnings'? (
                    <Earnings key={String(testing)} testing={testing} projects={projects} remote={remote} transfers={testing?[]:db.finance?.transfers}/>
                  ): (
                    <>
                      <p>Credentials are available only while your project is submitted for review.</p>
                      {!submitted.length&&<p className="dvBox">No submitted projects.</p>}
                      <div className="dvGrid">{submitted.map(p=><article className="dvBox" key={p.id}>
                        <small>{p.id}</small><h3>{p.name}</h3>
                        <VaultPanel remote={remote} id={p.id}/>
                      </article>)}</div>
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
