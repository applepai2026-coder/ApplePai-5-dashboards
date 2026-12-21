import {useState,useEffect} from 'react'
import {useSearchParams} from 'react-router-dom'
import {messageTargets} from './peopleDesk'
import { day } from '../distributor/data'
import { uid, by, roles } from './model'
import { useAdmin, List, Info, Tabs, opts, check } from './ui'
import { Rules } from './Finance'
const sections = [
  'Homepage',
  'Products',
  'Portfolio',
  'Directors',
  'Gallery',
  'Testimonials',
  'Media library',
]
const optional = { required: false }
export function CMS() {
  const {
    db: { a },
    commit,
    form,
    match,
  } = useAdmin()
  const [section, set] = useState('Homepage')
  function edit(r) {
    form(
      r ? 'Edit draft' : 'Create draft',
      [
        ['title', 'Title', 'text', r?.title],
        ['body', 'Content', 'textarea', r?.body],
        [
          'url',
          'Image URL (optional)',
          'url',
          r?.url?.startsWith('data:') ? '' : r?.url,
          { ...optional, pattern: 'https://.+' },
        ],
        [
          'file',
          'Local image (optional, max 250 KB)',
          'file',
          undefined,
          { ...optional, accept: 'image/jpeg,image/webp,image/png' },
        ],
      ],
      async (v, data) => {
        const file = data.get('file')
        delete v.file
        if (!v.url && r?.url?.startsWith('data:')) v.url = r.url
        if (file.size) {
          check(
            file.size <= 250000 && ['image/jpeg', 'image/webp', 'image/png'].includes(file.type),
            'Choose a PNG, WebP or JPEG under 250 KB.',
          )
          v.url = await new Promise((resolve, reject) => {
            const reader = new FileReader()
            reader.onload = () => resolve(reader.result)
            reader.onerror = () => reject(Error('Cannot read image'))
            reader.readAsDataURL(file)
          })
        }
        commit('Draft saved · ' + v.title, () => {
          if (r) Object.assign(r, v, { status: 'Draft' })
          else a.content.unshift({ ...v, id: uid(), section, status: 'Draft' })
        })
      },
    )
  }
  function publish(r, status) {
    commit(status + ' · ' + r.title, () => {
      r.status = status
      r.live = status === 'Published' ? { title: r.title, body: r.body, url: r.url } : null
      if (status === 'Published' && r.section === 'Homepage')
        for (const x of a.content)
          if (x !== r && x.section === 'Homepage' && x.live) {
            x.live = null
            x.status = 'Archived'
          }
    })
  }
  return (
    <>
      <Tabs options={sections} value={section} set={set} />
      <div className="acActions">
        <button className="acPrimary" onClick={() => edit()}>
          Create draft
        </button>
        <a className="acBtn" href="/">
          View public site
        </a>
      </div>
      <p>
        Publish to this tab’s website preview. The current live version stays up while you edit a draft.
      </p>
      <List
        rows={a.content.filter((r) => r.section === section && match(r))}
        render={(r) => (
          <>
            <Info title={r.title} status={r.status}>
              <button onClick={() => edit(r)}>Edit</button>
              {r.status !== 'Published' && (
                <button onClick={() => publish(r, 'Published')}>Publish</button>
              )}
              {r.status !== 'Archived' && (
                <button onClick={() => publish(r, 'Archived')}>Archive</button>
              )}
            </Info>
            <details className="acCMSPreview">
              <summary>Preview</summary>
              <h3>{r.title}</h3>
              <p>{r.body}</p>
              {r.url && <img loading="lazy" src={r.url} alt={r.title} />}
            </details>
          </>
        )}
      />
    </>
  )
}
function OperationsStatus({remote}){
  const [report,set]=useState(null),[busy,wait]=useState(false),[error,fail]=useState('')
  if(!remote?.operations)return null
  async function refresh(){
    wait(true);fail('')
    try{set(await remote.operations())}catch{fail('Status unavailable. Check the Supabase dashboard.')}
    finally{wait(false)}
  }
  const when=v=>v?new Date(v).toLocaleString('en-IN'):'No run recorded'
  return <details onToggle={e=>{if(e.currentTarget.open&&!busy)refresh()}}>
    <summary>Backups and scheduled jobs</summary>
    {report&&<><p>{report.backup.points} recovery points · Latest {when(report.backup.latest)}</p>
      {report.jobs.map(j=><p key={j.name}>{j.name.replace('applepai-','').replaceAll('-',' ')} · {j.active?j.status||'Waiting':'Paused'} · {when(j.checked)}</p>)}
      {report.jobs.length!==4&&<p role="alert">Check for missing scheduled jobs.</p>}</>}
    {error&&<p role="alert">{error}</p>}
    <button className="acBtn" disabled={busy} onClick={refresh}>{busy?'Checking…':'Refresh status'}</button>
  </details>
}
export function Messages() {
  const {
    db: { s, a },
    people, remote,
    form,
    commit,
    match,
  } = useAdmin()
  const [params]=useSearchParams()
  const [tab,pick]=useState('All')
  const target=people.find(u=>u.id===params.get('to')&&u.status==='Active')
  const filtered=a.messages.filter(m=>match(m)&&(
    tab==='All'||(tab==='Delivered'?m.status.startsWith('Delivered'):m.status===tab)))
  function create(kind) {
    const targets = {
      Role: roles,
      Team: opts(s.teams),
      Individual: opts(people.filter((u) => u.status === 'Active')),
    }[kind]
    form(
      'Compose notification',
      [
        ...(targets ? [['target', kind, targets,kind==='Individual'?target?.id:undefined]] : []),
        ['title', 'Subject'],
        ['body', 'Message', 'textarea'],
        ['schedule', 'Schedule in your local time (optional)', 'datetime-local', undefined, optional],
      ],
      (v) => {
        const recipients=messageTargets(people,kind,v.target)
        if(v.schedule)v.schedule=new Date(v.schedule).toISOString()
        check(recipients.length, 'No active recipients.')
        commit('Notification queued · ' + v.title, () =>
          a.messages.unshift({ ...v, id: uid(), kind, recipients, status: 'Scheduled' }),
        )
      },
    )
  }
  return (
    <>
      <div className="apdBanner"><div><small>In-app messages</small><h2>{target?'Message '+target.name:'Choose an audience'}</h2></div>
        {target&&<button onClick={()=>create('Individual')}>Compose</button>}
      </div>
      <div className="apdBar">
        {['Broadcast', 'Role', 'Team', 'Individual'].map((t) => (
          <button className="acBtn" key={t} onClick={() => create(t)}>
            {t}
          </button>
        ))}
      </div>
      <OperationsStatus remote={remote}/>
      <p>{remote&&!remote.practice?'Scheduled messages post automatically, even when this dashboard is closed.':'Preview messages post while this dashboard is open.'} Delivered means posted to the inbox.</p>
      {s.alerts.some(r=>r.recipient===(remote?.me.id||'admin')&&r.date)&&<details>
        <summary>My messages and reminders</summary>
        <List rows={s.alerts.filter(r=>r.recipient===(remote?.me.id||'admin')&&r.date)} render={r=><Info title={r.text} sub={r.date}/>}/>
      </details>}
      <Tabs options={['All','Scheduled','Delivered','Cancelled']} value={tab} set={pick}/>
      <List
        rows={filtered}
        render={(m) => (
          <Info
            title={m.title}
            sub={[m.kind, m.recipients.length + ' recipients', m.schedule&&new Date(m.schedule).toLocaleString('en-IN'), m.body]
              .filter(Boolean)
              .join(' · ')}
            status={m.status}
          >
            {m.status === 'Scheduled' && (
              <button
                onClick={() => form('Cancel scheduled message?',[],()=>commit('Cancelled notice · ' + m.title, () => (m.status = 'Cancelled')),'Cancel message')}
              >
                Cancel
              </button>
            )}
          </Info>
        )}
      />
    </>
  )
}
export function deliver({ s, d, a },live=false) {
  let changed = false
  for (const m of a.messages) {
    if (m.status !== 'Scheduled' || (m.schedule && Date.parse(m.schedule) > Date.now())) continue
    changed = true
    m.status = live?'Delivered':'Delivered in preview'
    const text = m.title + ' · ' + m.body
    const active=new Set([...a.users,...s.partners].filter(u=>u.status==='Active').map(u=>u.id))
    m.recipients=m.recipients.filter(id=>active.has(id))
    if(!m.recipients.length){m.status='Cancelled';continue}
    m.deliveredAt=new Date().toISOString()
    for(const u of a.users.filter(u=>u.role==='Distributor'&&m.recipients.includes(u.id)))s.alerts.unshift({recipient:u.id,page:'Notifications',text})
    for (const u of a.users.filter((u) => u.role === 'Developer' && m.recipients.includes(u.id)))
      (d.notices ??= []).unshift({ id: m.id+'-'+u.id, developer: u.id, text, date: day() })
    for (const p of s.partners) if (m.recipients.includes(p.id)) (p.notices ??= []).unshift(text)
  }
  return changed
}
function AccessHistory(){
  const {remote,people,match}=useAdmin()
  const [events,set]=useState([])
  const [busy,wait]=useState(false)
  const [more,show]=useState(false)
  const [error,fail]=useState('')
  async function load(before){
    wait(true);fail('')
    try{
      const page=await remote.accessHistory(before)
      set(old=>before?[...old,...page.events]:page.events)
      show(page.more)
    }catch(e){fail(e.message)}finally{wait(false)}
  }
  useEffect(()=>{load()},[])
  const name=id=>by(people,id)?.name||id
  return <>
    <div className="apdLine"><small>Sign-ins and access changes</small><button disabled={busy} onClick={()=>load()}>Refresh</button></div>
    {error&&<p role="alert">{error}</p>}
    <List rows={events.filter(e=>match(e,name(e.subject)+' '+name(e.actor)))} limit={50}
      empty={busy?'Loading events…':'No matching access events.'}
      render={e=><Info title={name(e.subject)+' · '+e.action}
        sub={new Date(e.at).toLocaleString('en-IN')+' · '+name(e.actor)} status={e.ends_sessions?'Sessions ended':null}/>}/>
    {more&&<button disabled={busy} onClick={()=>load(events.at(-1)?.cursor)}>Load older events</button>}
  </>
}

export function Security() {
  const {
    db: { a, d },
    page,remote,
    form,
    commit,
    match,
  } = useAdmin()
  const [tab, set] = useState('Audit log')
  if (page === 'logs')
    return (
      <>
        <Tabs options={['Audit log', 'Access log']} value={tab} set={set} />
        {tab==='Access log'&&remote?.accessHistory?<AccessHistory/>:(
          <List
            rows={[
              ...a.logs,
              ...d.projects.flatMap((p) =>
                (p.credentials||[]).flatMap((c) =>
                  c.history.map((text, i) => ({
                    id: c.id + '-' + i,
                    text: c.label + ' · ' + text,
                    at: p.name,
                    actor: 'Developer vault',
                    access: true,
                  })),
                ),
              ),
            ].filter((l) => match(l) && (tab === 'Audit log' || l.access))}
            render={(l) => <Info title={l.text} sub={l.at + ' · ' + l.actor} />}
          />
        )}
      </>
    )
  const config = a.settings
  return (
    <>
      <div className="acCard">
        <div className="apdLine"><h3>{config.company}</h3><span className="acTag">Company settings</span></div>
        <p>
          Website title · {config.site} · {config.support}
        </p>
        <p>
          {config.approval} · {config.timezone} · {config.currency}
        </p>
        <button
          className="acBtn"
          onClick={() =>
            form(
              'Save settings',
              [
                ['company', 'Company', 'text', config.company],
                ['site', 'Website title', 'text', config.site],
                ['support', 'Support email', 'email', config.support],

                [
                  'approval',
                  'Approval workflow',
                  ['Manual review', 'Manual review with note'],
                  config.approval,
                ],
                ['density', 'Display density', ['Comfortable', 'Compact'], config.density],
              ],
              (v) => commit('System settings updated', () => Object.assign(config, v)),
            )
          }
        >
          Edit settings
        </button>
      </div>
      <details className="acCard"><summary>Pricing & payment rules</summary><Rules /></details>
    </>
  )
}
