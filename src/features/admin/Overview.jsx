import { useEffect, useState, useRef, useMemo } from 'react'
import { useSearchParams } from 'react-router-dom'
import { motion, useReducedMotion } from 'motion/react'
import { Plus, Bug, LockKeyhole, Inbox, ChevronRight, ChevronLeft, Pause, Play, Wallet, Settings, TrendingUp, Bell, History, Users } from 'lucide-react'
import { money, day, dateText } from '../distributor/data'
import {ApprovalTabs} from './OwnerDesk'
import { by, queues } from './model'
import { Info, List, RecordLink, useAdmin } from './ui'
export {ProjectTools} from './Delivery'
import { InstallButton } from '../../components/Install'
import { workQueues, periodStats } from './home'

const bugCount = p => (p.bugs || []).filter(b=>!b.closedAt).length
const names = ['Financial overview','Project overview','Business analytics']
const colors = ['#fff','#ffc579','#62f3da']

export function Analytics({points,change,caption}) {
  const [index, pick] = useState(null)
  const i = Math.min(index ?? points.length-1, points.length-1)
  const values = points.flatMap(p=>p.values)
  const lo = Math.min(0,...values), hi = Math.max(1,...values)
  const x = j=>300*j/(points.length-1)
  const y = v=>77-71*(v-lo)/(hi-lo)
  return <div className="ahAnalytics">
    <strong>Business analytics</strong>
    <small>{caption||<>Revenue {change>0?'+':''}{money(change)} vs previous {points.length===12?'year':'month'}</>}</small>
    <div className="ahPlot">
      <svg viewBox="0 0 300 84" preserveAspectRatio="none" aria-hidden="true">
        {[6,41,77].map(v=><path key={v} d={'M0 '+v+'h300'} stroke="#ffffff36"/>)}
        {colors.map((color,k)=><polyline key={color} fill="none" stroke={color} vectorEffect="non-scaling-stroke" strokeWidth="2" strokeLinejoin="round" points={points.map((p,j)=>x(j)+','+y(p.values[k])).join(' ')}/>)}
        <path d={'M'+x(i)+' 0v84'} stroke="white" strokeDasharray="3 4"/>
      </svg>
      <input aria-label="Inspect chart" type="range" min="0" max={points.length-1} value={i} onChange={e=>pick(+e.target.value)} aria-valuetext={points[i].label+' '+points[i].values.map(money).join(', ')}/>
    </div>
    <div className="ahLegend"><b>{points.length>12?'Day ':''}{points[i].label}</b>{['Revenue','Expenses','Profit'].map((name,k)=><span key={name}><small style={{color:colors[k]}}>{name}</small><b>{money(points[i].values[k])}</b></span>)}</div>
  </div>
}

function Slides({period,lists,select}) {
  const {db} = useAdmin()
  const {stats:f,points,change} = useMemo(()=>periodStats(db,period),[db,period])
  return <Carousel names={names}>{slide=><>
      <div inert={slide!==0} className="ahSlide">
        <strong>Total revenue <Wallet/></strong><div className="ahAmount">{money(f.settled)}</div>
        <div className="ahAmounts">{[['Paid amount',f.payouts],['Pending amount',f.pending],['Project expenses',f.projectCosts],['Net profit',f.profit]].map(([label,value])=><div key={label}><small>{label}</small><b>{money(value)}</b></div>)}</div>
      </div>
      <div inert={slide!==1} className="ahSlide">
        <strong>Project overview <small>All dates</small></strong>
        <div className="ahNumbers">{['Unassigned','Started','Ready for payment','Development','Submitted','Delivered'].map(k=><button key={k} onClick={()=>select(k)}><small>{k}</small><b>{lists[k].length}</b></button>)}</div>
      </div>
      <div inert={slide!==2} className="ahSlide"><Analytics key={period} {...{points,change}}/></div>
  </>}</Carousel>
}

export function Carousel({names,children}){
  const [slide,set] = useState(0)
  const reduced = useReducedMotion()
  const [paused,pause] = useState(false)
  const [busy,hold] = useState(false)
  const start = useRef()
  const move = delta=>set(n=>(n+delta+names.length)%names.length)
  useEffect(()=>{
    if(paused||busy||reduced)return
    const timer=setInterval(()=>{if(!document.hidden)move(1)},5000)
    return ()=>clearInterval(timer)
  },[paused,busy,reduced,slide])
  return <section className="ahHero" aria-label="Business summaries" aria-roledescription="carousel"
    onTouchStart={e=>{start.current=e.target.closest('input')?null:e.touches[0];hold(true)}}
    onTouchCancel={()=>{hold(false);start.current=null}}
    onTouchEnd={e=>{
      hold(false)
      if(!start.current)return
      const end=e.changedTouches[0],dx=start.current.clientX-end.clientX
      if(Math.abs(dx)>45&&Math.abs(dx)>Math.abs(end.clientY-start.current.clientY))move(Math.sign(dx))
      start.current=null
    }}
    onFocus={e=>{if(e.target.matches(':focus-visible, input'))pause(true)}}>
    <motion.div className="ahTrack" animate={{x:-slide*100+'%'}} initial={false} transition={reduced?{duration:0}:{type:'spring',stiffness:275,damping:32}}>
      {children(slide)}
    </motion.div>
    <div className="ahControls">
      <button aria-label="Previous slide" onClick={()=>move(-1)}><ChevronLeft/></button>
      {names.map((name,i)=><button key={name} aria-label={name} aria-pressed={slide===i} onClick={()=>set(i)}><i/></button>)}
      <button aria-label="Next slide" onClick={()=>move(1)}><ChevronRight/></button>
      {!reduced&&<button aria-label={paused?'Resume slides':'Pause slides'} onClick={()=>pause(!paused)}>{paused?<Play/>:<Pause/>}</button>}
    </div>
  </section>
}

function Shortcuts({items}) {
  const {go}=useAdmin()
  return <div className="ahShortcuts">{items.map(([label,Icon,path,n])=>
    <button key={label} onClick={()=>go(path)}><span><Icon/>{n>0&&<em>{n}</em>}</span>{label}</button>)}</div>
}

export function Overview(){
  const {db,remote,count,go,match,directory}=useAdmin()
  const [params,change]=useSearchParams()
  const requested=params.get('period')
  const period=/^[1-9]\d{3}(-(0[1-9]|1[0-2]))?$/.test(requested)?requested:day().slice(0,7)
  const yearly=period.length===4
  const tests=new Set(directory.owners.filter(o=>o.test_at).map(o=>o.sale))
  const salesCount=db.s.deals.filter(s=>s.status==='Approved'&&!s.paymentHold&&(s.paidAt||!s.captured&&tests.has(s.id))).length
  const lists=workQueues(db)
  for(const o of directory.owners){
   if(!o.test_at||o.stage>2)continue
   const sale=db.s.deals.find(s=>s.id===o.sale)
   if(!sale||sale.paidAt||sale.paymentHold||sale.captured)continue
   lists.Development.push({id:o.sale,title:db.s.leads.find(l=>l.id===sale.lead)?.name,page:'projects?group=Development&stage=Test+purchases',detail:'Test purchase · '+['Start development','In progress','Ready'][o.stage]})
  }
  const keys=Object.keys(lists)
  const tab=keys.includes(params.get('work'))?params.get('work'):keys.find(k=>lists[k].length)||keys[0]
  const bar=useRef(null)
  function select(work,scroll=true){
    change({period,work},{replace:true,state:{preserveAdminScroll:true}})
    if(scroll)bar.current.scrollIntoView({block:'start'})
  }
  function setPeriod(value){if(value)change({work:tab,period:value},{replace:true,state:{preserveAdminScroll:true}})}
  useEffect(()=>{
    const el=bar.current.querySelector('[aria-pressed=true]')
    bar.current.scrollLeft=el.offsetLeft-(bar.current.clientWidth-el.offsetWidth)/2
  },[tab])
  const first=(remote?.me.name||by(db.a.users,'admin')?.name||'Admin').split(' ')[0]
  const hour=(new Date(Date.now()+19800000)).getUTCHours()
  const year=Number(day().slice(0,4))
  return <>
    <div className="ahIntro"><div><p>Good {hour<12?'morning':hour<17?'afternoon':'evening'}, {first}</p><h1>Overview</h1></div>
      <div className="rfActions"><button onClick={()=>go('pending')}>Pending</button><button onClick={()=>go('sells')}>Sales <b>{salesCount}</b></button>
      <button onClick={()=>go('approvals')}>Approvals <b>{count}</b><ChevronRight/></button></div></div>
    <div className="ahPeriod">
      <div>{['Monthly','Yearly'].map((label,i)=><button key={label} aria-pressed={yearly===!!i} onClick={()=>setPeriod(i?period.slice(0,4):yearly?period+day().slice(4,7):period)}>{label}</button>)}</div>
      {yearly?<select aria-label="Year" value={period} onChange={e=>setPeriod(e.target.value)}>{Array.from({length:12},(_,i)=><option key={i}>{year-i}</option>)}</select>:
        <input type="month" aria-label="Month" min={year-11+'-01'} max={year+'-12'} value={period} onChange={e=>setPeriod(e.target.value)}/>}
    </div>
    {db.s.deals.some(s=>s.testPayment)&&<p role="status">Includes Razorpay test sales. Test amounts are simulated and must not be transferred.</p>}
    <div className="ahSummary">
      <Slides {...{period,lists,select}}/>
      <Shortcuts items={[[remote?.project?'New project':'Projects',Plus,remote?.project?'projects?create=1':'projects'],['Approvals',Inbox,'approvals',count],['Bugs',Bug,'bugs',db.d.projects.reduce((n,p)=>n+bugCount(p),0)],['Credentials',LockKeyhole,'credentials'],['Salon owners',Users,'owners']]}/>
    </div>
    <div className="ahIntro"><h2>Project activity</h2><small>All dates</small></div>
    <div className="ahTabs" ref={bar}>{keys.map(k=><button key={k} aria-pressed={k===tab} onClick={()=>select(k,false)}>{k} <b>{lists[k].length}</b></button>)}</div>
    <List key={tab} rows={lists[tab].filter(r=>match(r))} empty={'No projects in '+tab.toLowerCase()} render={r=>
      <button className="acRow ahRecord" onClick={()=>r.page==='leads'?go('projects?enquiry='+encodeURIComponent(r.id)):go(r.page,r.page.includes('?')?undefined:r.id)}><span><b>{r.title}</b><small>{r.detail}</small></span>
        {r.due&&<strong className={r.overdue?'ahLate':''}>Due {dateText(r.due)}</strong>}<ChevronRight/></button>}/>
  </>
}

export function More(){
  const {count,db,remote}=useAdmin()
  const inbox=db.a.messages.filter(m=>m.status.startsWith('Delivered')&&m.recipients.includes(remote?.me.id||'admin'))
  return <><Shortcuts items={[['Approvals',Inbox,'approvals',count],['Sales records',TrendingUp,'sales'],['Enquiries',Users,'leads'],['Bugs',Bug,'bugs'],['Credentials',LockKeyhole,'credentials'],['Salon owners',Users,'owners'],['Messages',Bell,'notifications'],['Logs',History,'logs'],['Settings',Settings,'settings']]}/>
    <details className="acCard"><summary>My messages · {inbox.length}</summary>
      <List rows={inbox} render={m=><Info title={m.title} sub={m.body}/>}/>
    </details>
    <InstallButton/></>
}

export function Approvals(){return <ApprovalTabs><OtherApprovals/></ApprovalTabs>}
function OtherApprovals() {
  const { db, match, count } = useAdmin()
  const [params, change] = useSearchParams()
  const groups = queues(db)
  const queue = params.get('queue')
  const selected = groups.some(([name]) => name === queue) ? queue : ''
  const { s, a } = db
  const salon = r => by(s.leads, r.lead || (r.invoice && by(a.invoices, r.invoice)?.lead))?.name
  return (
    <>
      <div className="acActions acQueueControls">
        <select
          aria-label="Approval category"
          value={selected}
          onChange={(e) => change(e.target.value ? { queue: e.target.value } : {})}
        >
          <option value="">All categories ({count})</option>
          {groups.map(([name, , rows]) => (
            <option key={name} value={name}>
              {name} ({rows.length})
            </option>
          ))}
        </select>
        {selected && <button onClick={() => change({})}>Show all</button>}
      </div>
      {groups
        .filter(([name]) => !selected || name === selected)
        .map(([name, page, rows]) => {
          const filtered = rows.filter((r) => match(r, salon(r)))
          return filtered.length ? (
            <div key={name}>
              <h2>
                {name} · {filtered.length}
              </h2>
              <List
                rows={filtered}
                render={(r) => (
                  <Info
                    title={r.salon || r.name || salon(r) || r.reference || r.vendor || r.category || name}
                    sub={[
                      r.reference,
                      r.scope,
                      r.topic,
                      r.due,
                      r.email,
                      r.price && money(r.approvedTotal ?? r.price),
                      r.amount && money(r.amount),
                      r.category,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  >
                    {page==='sales'||page==='leads'?
                      <RecordLink page={'projects?'+(page==='sales'?'deal':'enquiry')+'='+encodeURIComponent(r.id)}/>:
                      <RecordLink page={page} id={r.id} />}
                  </Info>
                )}
              />
            </div>
          ) : null
        })}
      {!groups.some(([name, , rows]) => (!selected || name === selected) && rows.length) && (
        <p>All caught up.</p>
      )}
    </>
  )
}
