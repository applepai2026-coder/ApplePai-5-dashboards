import ReferralPanel from '../ReferralPanel'
import Handovers from '../Handovers'
import {PersonalFinance} from '../PersonalFinance'
import { load } from '../admin/model'
import { successful } from '../business'
import { appUrl } from '../../pwa'
import {headerOffset} from '../tabOffsets'
import { Segmented } from '../../components/Controls'
import {InstallButton} from '../../components/Install'
import {SiteActions} from '../ProjectUI'
import { useRef, useState, useEffect } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import {
  Bell,
  CalendarDays,
  ChevronDown,
  ClipboardList,
  Contact,
  LayoutDashboard,
  Menu,
  PanelLeft,
  Plus,
  Search,
  Settings,
  Store,
  Trophy,
  Users,
  Wallet,
  X,
} from 'lucide-react'
import { day, key, overdue } from './data'
import { Workspace, actions, labels, RecordDialog, active } from './Workspace'
import {Portfolio,Earnings,Directory} from './Portfolio.jsx'
import Operations from './Operations'
import '@fontsource-variable/inter'
import { MotionConfig, motion, LayoutGroup } from 'motion/react'
import { ThemeSwitch } from '../../components/ui'
import '../../components/adl.css'
import './desk.css'
import './polish.css'
import './portfolio.css'

const pages = [
  ['Overview', LayoutDashboard],
  ['Projects', Store, 'projects'],
  ['Teams', Users, 'teams'],
  ['Partners', Contact, 'partners'],
  ['Salon leads', Store, 'leads'],
  ['Assignments', ClipboardList, 'tasks'],
  ['Meetings', CalendarDays, 'meetings'],
  ['Conversions', Trophy, 'deals'],
  ['Earnings', Wallet, 'payments'],
  ['Notifications', Bell],
  ['Settings', Settings],
]
const mainPages = ['Overview', 'Projects', 'Teams', 'Partners', 'Earnings']
const salesPages = ['Salon leads', 'Assignments', 'Meetings', 'Conversions']
const salesTabs = ['Salons', 'Assignments', 'Meetings', 'Sales']
const url = (name) =>
  '/distributor/' + (name === 'Overview' ? '' : name.toLowerCase().replaceAll(' ', '-'))

export default function Distributor({ preview, remote }) {
  const navigate = useNavigate()
  const { section } = useParams()
  const [page, , type] =
    pages.find(([name]) => url(name) === '/distributor/' + (section || '')) || pages[0]
  const inSales = salesPages.includes(page)
  const current = inSales ? 'Projects' : page
  const dbState = useState(remote?.data || preview || (() => load().s))
  const db=remote?.data||dbState[0], save=remote?(value)=>remote.save(value).then(()=>true).catch(e=>{tell(e.message);return false}):dbState[1]
  const [collapsed, collapse] = useState(false)
  const [mobile, menu] = useState(false)
  const [popup, pop] = useState('')
  const [query, search] = useState('')
  const [modal, setModal] = useState(null)
  const [team, choose] = useState('')
  const [notice, tell] = useState('')
  const location = useLocation()
  const filter = location.state?.filter || ''
  const searchRef = useRef(null)
  const rail = useRef(null)
  const menuButton = useRef(null)
  useEffect(() => {
    if (!mobile) return
    const media = matchMedia('(min-width:951px)')
    const reset = () => menu(false)
    media.addEventListener('change', reset)
    rail.current.querySelector('.selected')?.focus()
    return () => {
      media.removeEventListener('change', reset)
      menuButton.current?.focus({ preventScroll: true })
    }
  }, [mobile])
  const origin = useRef(null)
  useEffect(() => {
    if (preview || modal) return
    function shortcut(e) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        menu(false)
        pop('command')
        searchRef.current?.focus()
      }
      if (e.key === 'Escape') clear()
    }
    document.addEventListener('keydown', shortcut)
    return () => document.removeEventListener('keydown', shortcut)
  }, [preview, modal])
  const { profile } = db
  const data = {}
  for (const collection of Object.keys(labels)) {
    data[collection] = db[collection].filter(r => !team ||
      (collection === 'teams' ? r.id === team : r.team === team))
  }
  function name(id) {
    return [...db.teams, ...db.partners, ...db.leads].find((r) => r.id === id)?.name || ''
  }
  function stats(id) {
    const belongs = (r) => r.team === id || r.partner === id
    const tasks = data.tasks.filter(belongs)
    return {
      members: data.partners.filter(belongs).length,
      open: tasks.filter(active).length,
      done: tasks.filter((t) => t.status === 'Completed').length,
      wins: data.deals.filter((d) => belongs(d) && successful(d)).length,
    }
  }
  function clear() {
    pop('')
    menu(false)
    search('')
  }
  function go(name, initial = '') {
    clear()
    navigate(url(name), { state: { filter: initial } })
  }
  function show(type, row = {}, edit = false) {
    if(remote&&type==='leads'&&edit&&!row.id){clear();return navigate(url('Projects'),{state:{new:true}})}
    clear()
    if (!modal) origin.current = popup === 'command' ? searchRef.current : document.activeElement
    setModal({ type, row, edit })
  }
  function commit(type, item) {
    const previous = db[type].find((r) => r.id === item.id)
    const updated = previous ? db[type].map((r) => (r.id === item.id ? item : r)) : [item, ...db[type]]
    const action = previous ? 'Updated' : 'Created'
    const text = [
      action + ' ' + labels[type].toLowerCase(),
      item.name || name(item.lead),
      item.status,
      item.partner && name(item.partner),
      item.reason,
      item.previous && 'Previously ' + item.previous,
    ]
      .filter(Boolean)
      .join(' · ')
    const event = {
      id: crypto.randomUUID(),
      date: day(),
      text,
      team: item.team,
      partner: item.partner,
      previousPartner: previous?.partner,
      lead: item.lead,
      record: item.id,
    }
    const next = {
      ...db,
      [type]: updated,
      history: [event, ...db.history],
      alerts: [{ text, page: pages.find((p) => p[2] === type)[0] }, ...db.alerts],
    }
    if(remote)return remote.save(next).then(()=>true).catch(e=>{tell(e.message);return false})
    save(next)
    tell(text)
    if (team && item.team !== team) choose('')
    return true
  }
  useEffect(() => {
    try {
      if (!preview && !remote) sessionStorage.setItem(key, JSON.stringify(db))
    } catch {
      tell('Storage unavailable. Preview changes last until refresh.')
    }
  }, [db])
  useEffect(() => {
    if (!notice) return
    const timer = setTimeout(() => tell(''), 3800)
    return () => clearTimeout(timer)
  }, [notice])
  useEffect(() => {
    if (!preview) document.title = page + ' · ApplePai Distributor'
    clear()
    if(!inSales)choose('')
    setModal(null)
  }, [location.key])
  const alerts = [...db.alerts]
  if (profile.reminders && db.tasks.some(overdue) && !db.reminderRead)
    alerts.unshift({ text: 'You have overdue tasks', page: 'Assignments', reminder: true })
  const unread = alerts.filter((a) => !a.read).length
  function markRead(target) {
    save({
      ...db,
      reminderRead: db.reminderRead || !target || !!target.reminder,
      alerts: db.alerts.map((a) => (!target || a === target ? { ...a, read: true } : a)),
    })
  }
  const results = ['leads', 'partners', 'teams']
    .flatMap((k) =>
      data[k]
        .filter((r) =>
          [r.name, r.owner, r.email, r.area, r.phone]
            .join(' ')
            .toLowerCase()
            .includes(query.toLowerCase()),
        )
        .map((r) => [k, r]),
    )
    .slice(0, 8)
  const commands = pages.filter(([title]) => query.trim() ? title.toLowerCase().includes(query.trim().toLowerCase()) : mainPages.includes(title))
  function keyboard(e) {
    const list = [searchRef.current, ...searchRef.current.parentElement.querySelectorAll('.dPop button')]
    const i = list.indexOf(e.target)
    if (e.key === 'Enter' && !i) {
      e.preventDefault()
      list[1]?.click()
    }
    if (['ArrowDown', 'ArrowUp'].includes(e.key)) {
      e.preventDefault()
      list[(i + (e.key === 'ArrowDown' ? 1 : -1) + list.length) % list.length].focus()
    }
  }
  const value = { origin, remote, db, data, show, go, name, stats, commit, team }
  return (
    <MotionConfig reducedMotion="user" transition={{ type: 'spring', stiffness: 430, damping: 36 }}>
      <LayoutGroup id="distributor">
        <Workspace.Provider value={value}>
          <div
            className={'desk shell ' + (collapsed ? 'collapsed ' : '') + (mobile ? 'drawer' : '')}
            onKeyDown={(e) => {
              if (e.key === 'Escape') clear()
            }}
          >
            {mobile && <button className="dScrim" onClick={clear} aria-label="Close navigation" />}
            <aside ref={rail} aria-label="Distributor navigation">
              <Link onClick={clear} className="dBrand" to="/distributor">
                <img src="/mark.svg" alt="" /> <span>ApplePai</span>
              </Link>
              {pages.filter(([title]) => mainPages.includes(title)).map(([title, Icon]) => (
                <div key={title}>
                  <button
                    title={title}
                    aria-current={current === title ? 'page' : undefined}
                    className={current === title ? 'selected' : ''}
                    onClick={() => go(title)}
                  >
                    {current === title && <motion.i layoutId="deskActive" className="deskActive" />}
                    <Icon size={18} />
                    <span>{title}</span>
                  </button>
                </div>
              ))}
              <div className="dOrg">
                <b>{profile.organization}</b>
                <small>Distributor · {profile.area}</small>
                {!remote&&<small>Read-only preview</small>}
              </div>
            </aside>
            <div className="deskMain" inert={mobile || undefined}>
              <div className="dTop" ref={headerOffset}>
                <button
                  className="dIcon desktopToggle"
                  aria-label="Toggle sidebar"
                  aria-expanded={!collapsed}
                  onClick={() => collapse(!collapsed)}
                >
                  <PanelLeft size={19} />
                </button>
                <button
                  ref={menuButton}
                  className="dIcon phoneToggle"
                  aria-label="Menu"
                  onClick={() => menu(true)}
                >
                  <Menu />
                </button>
                <div
                  className="dSearch"
                  onKeyDown={keyboard}
                  onBlur={(e) => {
                    if (!e.currentTarget.contains(e.relatedTarget) && popup === 'command') clear()
                  }}
                >
                  <Search size={17} />
                  <input
                    ref={searchRef}
                    onFocus={() => {
                      if (!modal && !origin.current) pop('command')
                    }}
                    onClick={() => pop('command')}
                    placeholder="Search teams, partners, salons…"
                    aria-label="Global search"
                    value={query}
                    onChange={(e) => {
                      search(e.target.value)
                      pop('command')
                    }}
                  />
                  {!query && (
                    <span aria-hidden="true" className="shortHint">
                      Search…
                    </span>
                  )}
                  <kbd>Ctrl K</kbd>
                  {popup === 'command' && (
                    <div className="dPop">
                      {query.trim() &&
                        results.map(([k, r]) => (
                          <button key={r.id} onClick={() => show(k, r)}>
                            {r.name}
                            <small>{labels[k]}</small>
                          </button>
                        ))}
                      {commands.map(([title, Icon]) => (
                        <button key={title} onClick={() => go(title)}>
                          <Icon size={16} />
                          {title}
                        </button>
                      ))}
                      {!results.length && !commands.length && <p>No matches</p>}
                    </div>
                  )}
                </div>
                <ThemeSwitch />
                <div className="dRelative">
                  <button
                    className="dIcon"
                    aria-label="Notification centre"
                    onClick={() => go('Notifications')}
                  >
                    <Bell size={20} />
                    {unread > 0 && <i />}
                  </button>
                </div>
                <div className="dRelative">
                  <button
                    className="profileBtn"
                    aria-label="Distributor profile"
                    onClick={() => pop(popup === 'profile' ? '' : 'profile')}
                  >
                    <i>
                      {profile.name
                        .split(' ')
                        .map((w) => w[0])
                        .join('')
                        .slice(0, 2)}
                    </i>
                    <span>
                      {profile.name}
                      <small>Distributor</small>
                    </span>
                    <ChevronDown size={15} />
                  </button>
                  {popup === 'profile' && (
                    <div className="dPop">
                      <button onClick={() => go('Settings')}>Profile & settings</button>
                      <div className="dsSite"><strong>ApplePai official website</strong><p>Try the Salon CRM demo or share the website with your partners.</p><SiteActions /></div><InstallButton/>
                      {!remote&&<Link to={appUrl('/login')}>Exit preview</Link>}
                    </div>
                  )}
                </div>
              </div>
              {popup && popup !== 'command' && (
                <button className="dismiss" aria-label="Dismiss" onClick={clear} />
              )}
              <div className="dContent">
                {remote?.modeSwitch}
                {page!=='Overview'&&<div className="dFlex titleBar">
                  <div>
                    <small className="contextLine">Distributor / {profile.area}</small>
                    <h1>{current}</h1>
                  </div>
                  {(inSales||type==='teams'||type==='partners') && (
                    <div className="dActions">
                      {inSales&&<select
                        aria-label="Team selector"
                        value={team}
                        onChange={(e) => choose(e.target.value)}
                      >
                        <option value="">All teams</option>
                        {db.teams.map((t) => (
                          <option value={t.id} key={t.id}>
                            {t.name}
                          </option>
                        ))}
                      </select>}
                      {(actions[type] || page === 'Overview') && (
                        <button className="dBtn primaryD" onClick={() => show(type || 'leads', {}, true)}>
                          <Plus size={16} />
                          {!type||type==='leads'?'Add new salon project':actions[type]}
                        </button>
                      )}
                    </div>
                  )}
                </div>}
                {inSales && (
                  <div className="salesTabs">
                    <Segmented values={salesTabs} value={salesTabs[salesPages.indexOf(page)]}
                      change={tab => go(salesPages[salesTabs.indexOf(tab)])} label="Salon activity" />
                  </div>
                )}
                {(page==='Overview'||type==='projects')&&<ReferralPanel remote={remote}/>}
              {(page==='Overview'||type==='projects'||page==='Notifications')&&<Handovers remote={remote} expanded={page==='Notifications'}/>}
                {(page==='Overview'||type==='projects')&&<Portfolio key={location.key} overview={page==='Overview'} create={location.state?.new}/>}
                {type==='projects'&&<div className="pjActions">{salesPages.map((x,i)=><button key={x} onClick={()=>go(x)}>{salesTabs[i]}</button>)}</div>}
                {type==='payments'&&<Earnings/>}
                {['teams','partners'].includes(type)&&<Directory key={type} type={type}/>}
                {inSales&&<Operations key={location.key} type={type} initial={filter}/>}
                {page==='Settings'&&db.payments.some(p=>!p.direct)&&<details className="dCard"><summary>Previous distributor transfers</summary><Operations type="payments" initial=""/></details>}
                {page==='Settings'&&remote&&<details className="dCard"><summary>Expense claims and transfer history</summary><PersonalFinance remote={remote}/></details>}
                {page === 'Notifications' && (
                  <div className="dCard">
                    <button className="dLink" onClick={() => markRead()}>
                      Mark all read · {unread}
                    </button>
                    {!alerts.length && <p>No notifications yet</p>}
                    {alerts.map((a, i) => (
                      <button
                        key={i}
                        className="rank"
                        onClick={() => {
                          markRead(a)
                          go(a.page)
                        }}
                      >
                        <b>{a.text}</b>
                        {!a.read && <span className="dTag">New</span>}
                      </button>
                    ))}
                  </div>
                )}
                {page==='Settings'&&remote?.account}
                {page === 'Settings' && (
                  <form
                    className="dCard preferences"
                    onSubmit={async (e) => {
                      e.preventDefault()
                      const fields = Object.fromEntries(new FormData(e.currentTarget))
                      if(await save({ ...db, profile: { ...fields, reminders: !!fields.reminders } })!==false)tell('Profile saved')
                    }}
                  >
                    <div className="dFlex">
                      <h3>Distributor profile</h3>
                      <span className="dTag">{profile.organization}</span>
                    </div>
                    {['name', 'organization', 'area', 'email', 'phone'].map((k) => (
                      <label key={k}>
                        {k}
                        <input
                          name={k}
                          required={k !== 'phone'}
                          type={k === 'email' ? 'email' : 'text'}
                          defaultValue={profile[k]}
                        />
                      </label>
                    ))}
                    <label className="inlineCheck">
                      <input name="reminders" type="checkbox" defaultChecked={profile.reminders} />
                      Show overdue task reminders
                    </label>
                    <button className="dBtn primaryD">Save profile</button>
                  </form>
                )}
              </div>
            </div>
            <nav inert={mobile || undefined} className="dBottom" aria-label="Distributor shortcuts">
              {mainPages.map((title) => {
                const Icon = pages.find(([name]) => name === title)[1]
                return (
                  <button
                    key={title}
                    aria-current={current === title ? 'page' : undefined}
                    onClick={() => go(title)}
                  >
                    {current === title && <motion.i className="deskActive" layoutId="bottomActive" />}
                    <Icon size={20} />
                    {title}
                  </button>
                )
              })}
            </nav>
            {notice && (
              <div className="dToast" role="status">
                {notice}
                <button aria-label="Dismiss update" onClick={() => tell('')}>
                  <X size={16} />
                </button>
              </div>
            )}
            {modal && (
              <RecordDialog
                key={modal.type + modal.edit + modal.row.id}
                modal={modal}
                close={() => setModal(null)}
              />
            )}
          </div>
        </Workspace.Provider>
      </LayoutGroup>
    </MotionConfig>
  )
}
