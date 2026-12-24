import {BuildActions} from '../ProjectBrief'
import {Delivery,Issues} from './Delivery'
import {useEffect, useRef, useState} from 'react'
import {useSearchParams} from 'react-router-dom'
import {ArrowLeft, ArrowUpRight, CalendarDays, ChevronRight, MapPin, MessageCircle, Phone, Plus, Search, SlidersHorizontal, Store} from 'lucide-react'
import {Tabs, VaultPanel, VaultRequests} from '../ProjectUI'
import {mobile} from '../mobile'
import {money,dateText} from '../distributor/data'
import {supportStart} from '../ownerRules'
import {CRM,canDevelop} from '../business'
import {projectAccounts,by} from './model'
import {ProjectPay} from './Finance'
import {useAdmin} from './ui'
import SaleActions,{useAssignment} from './SaleActions'
import {activity,projectIndex,sections,matchesProject,supportEnd} from './projectIndex'
import './workspace.css'

const groups=Object.keys(sections)
const filterNames=['team','distributor','partner','developer','self','date']
const detailKeys=['lead','deal','enquiry','record','panel']
const locationOf=l=>[l.area,l.city].filter(Boolean).join(', ')
const linkOf=l=>/^https:\/\/(?:maps\.app\.goo\.gl|(?:www\.|maps\.)?google\.com|goo\.gl)\//i.test(l.map)?l.map:
  'https://www.google.com/maps/search/?api=1&query='+encodeURIComponent([l.name,locationOf(l)].join(' '))
const ownerOf=r=>r.lead.adminSeller||r.sale?.marketing==='admin'?'Admin':r.partner?.name||r.distributor?.name
const devOf=r=>r.project?.selfDevelopment?'Admin':r.developer?.name
function Facts({items}){
  return <dl className="axFacts">{items.filter(([,v])=>v!==undefined&&v!==null&&v!=='').map(([k,v])=>
    <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
}

function Identity({row:r,label}){
  const l=r.lead, phone=mobile(l.phone)
  return <>
    <div className="axHeading"><span><Store/></span><h3>{l.name||'Salon enquiry'}</h3>
      <b data-good={!!r.sale?.paidAt}>{label}</b></div>
    <div className="axContact">
      <div><strong>{l.owner||r.project?.name}</strong><small>{l.phone}</small></div>
      {phone&&<>
        <a aria-label={'WhatsApp '+l.owner} href={'https://wa.me/91'+phone} target="_blank" rel="noreferrer"><MessageCircle/></a>
        <a aria-label={'Call '+l.owner} href={'tel:+91'+phone}><Phone/></a>
      </>}
    </div>
    {locationOf(l)&&<a className="axMap" href={linkOf(l)} target="_blank" rel="noreferrer"><MapPin/>{locationOf(l)}<ArrowUpRight/></a>}
  </>
}

function Record({row:r,group,open,assign,openAssigned}){
  const {remote,commit}=useAdmin()
  const p=r.project
  const label=group==='Development'&&r.testStage!=null?'Test · '+['Purchase received','In progress','Development ready','Ready for setup','Awaiting owner','Owner confirmed'][r.testStage]:group==='Delivered'?r.groups.Delivered.at(-1):r.groups[group][0]
  return <article className="axCard statusProject">
    <Identity row={r} label={label==='New enquiries'?'New enquiry':label}/>
    <div className="orderPhase">{group==='Development'?(p?.status||label):label}</div>
    <details><summary>Project details</summary><Facts items={[
      ['Marketing',ownerOf(r)],['Team',r.team?.name],['Developer',devOf(r)],
      ['Meeting',r.meeting&&dateText(r.meeting.date)+' · '+r.meeting.time],
      ['Deadline',group==='Development'&&p?.due?dateText(p.due):null],
      ['Handover',supportStart(p,r.sale)&&dateText(supportStart(p,r.sale))],
      ['Support ends',supportStart(p,r.sale)&&dateText(supportEnd(supportStart(p,r.sale)))],
      ['Development fee',group==='Development'&&p?money(p.fee):null],
      ['Milestones',group==='Development'&&p?.steps?.length?p.steps.filter(t=>t.done).length+' of '+p.steps.length:null],
      ['Customer',r.sale?.status==='Approved'?(r.sale.paidAt?'Paid':r.sale.captured?'Confirm receipt':'Awaiting payment')+' · '+money(r.sale.approvedTotal ?? r.sale.price):null],
      ['Reason',r.lead.rejection||r.sale?.reason||r.enquiry?.reason]
    ]}/></details>
    <div className="axButtons">
      {group==='Sales'&&<SaleActions row={r} openAssigned={openAssigned}/>}
      {group==='Development'&&p?.selfDevelopment&&canDevelop(r.sale)&&<>
       {p.status==='New assignment'&&<button className="acPrimary" onClick={()=>commit('Development started',()=>{
        p.status='In progress'
        p.events.unshift({time:Date.now(),date:new Date(Date.now()+19800000).toISOString().slice(0,10),text:'Development started'})
       })}>Start project</button>}
       <BuildActions remote={remote} p={p}/></>}
      {group==='Development'&&r.testStage==null&&!p&&canDevelop(r.sale)&&<button className="acPrimary" onClick={()=>assign(r.sale)}>Assign development</button>}
      <button onClick={open}>{group==='Delivered'?'View handover':group==='Development'&&p?.status==='Submitted'?'Review submission':'Open project'} <ChevronRight/></button>
    </div>
  </article>
}

function Details({row:r,back,choose,panel,delivery,assign,openAssigned}){
  const {db,remote,go}=useAdmin()
  const {lead:l,sale,project:p}=r
  const approved=sale?.status==='Approved'
  const pages=['Overview',!r.standalone&&'Marketing',(p||approved)&&'Development',approved&&'Finance',
    p&&remote?.vault&&'Credentials',p&&'Delivery',p&&'Bugs','Activity'].filter(Boolean)
  const current=pages.includes(panel)?panel:'Overview'
  const account=current==='Finance'&&approved&&by(projectAccounts(db),sale.id)
  const events=current==='Activity'?activity(db,r):[]
  const related=item=>item.lead===l.id
  return <section className="axDesk">
    <div className="axTitle"><button onClick={back}><ArrowLeft/>All projects</button><strong>{l.name}</strong></div>
    <div className="axSticky"><Tabs options={pages} value={pages.indexOf(current)} onChange={i=>choose(pages[i])}/></div>
    <article className="axCard axDetail">
      {current==='Overview'&&<>
        <Identity row={r} label={r.standalone?p.status:r.status}/>
        <Facts items={[['Branches',l.branches],['Source',l.source],['Marketing',ownerOf(r)],['Distributor',r.distributor?.name],
          ['Team',r.team?.name],['Developer',devOf(r)],['Development',p?.status],['CRM base price',sale?.basePrice?money(sale.basePrice):sale?.planConfirmed?money(sale.price):'₹38,000–70,000 by branch count'],['Approved total',sale?.approvedTotal && money(sale.approvedTotal)],
          ['Enquiry reference',r.enquiry?.id],['Preferred time (IST)',r.enquiry?.time],['Email',r.enquiry?.email],['Scope',sale?.scope],['Notes',l.notes],['Reason',l.rejection||sale?.reason||r.enquiry?.reason]]}/>
        <div className="axButtons">
          <SaleActions row={r} openAssigned={openAssigned}/>
          {approved&&!p&&canDevelop(sale)&&<button onClick={()=>assign(sale)}>Assign development</button>}
          {approved&&<button onClick={()=>choose('Finance')}>Payment details</button>}
          {p&&<button onClick={()=>choose('Development')}>Review development</button>}
        </div>
      </>}
      {current==='Marketing'&&<>
        <h3>Marketing · {r.status}</h3>
        <Facts items={[['Seller',ownerOf(r)],['Distributor',r.distributor?.name],['Team',r.team?.name],['Partner',r.partner?.name],
          ['Assigned',l.assignedAt],['Started',l.saleStarted],['Instructions',r.task?.notes],['Agreed scope',sale?.scope]]}/>
        {sale?.mediaId&&remote?.download&&<button onClick={()=>remote.download(sale.mediaId)}>Download quotation</button>}
        {db.s.meetings.filter(related).map(m=><p key={m.id}><CalendarDays/> {dateText(m.date)} · {m.time} · {m.outcome||m.status}</p>)}
        {db.s.visits.filter(related).map(v=><div key={v.id}><strong>{v.created} · {v.interest||v.outcome}</strong><p>{v.notes}</p>
          {v.mediaId&&remote?.download&&<button onClick={()=>remote.download(v.mediaId)}>Visit evidence</button>}</div>)}
        <div className="axButtons"><SaleActions row={r} openAssigned={openAssigned}/>
          {l.id&&!r.enquiry&&<button onClick={()=>go('leads',l.id)}>Salon record</button>}
          {sale&&<button onClick={()=>go('sales',sale.id)}>Quotation record</button>}
        </div>
      </>}
      {current==='Development'&&(p?delivery(p):<>
        <h3>Development unassigned</h3><p>{sale.scope}</p>
        {canDevelop(sale)?<button className="acPrimary" onClick={()=>assign(sale)}>Assign development</button>:<p>Confirm full payment before assigning development.</p>}
      </>)}
      {current==='Finance'&&<>
        <h3>{sale.paidAt?'Customer paid':'Customer payment pending'}</h3>
        {account&&<Facts items={[['Verified receipts',money(account.received)],['Balance',money(account.balance)],
          ['Marketing fees',money(account.marketing)],['Developer fees',money(account.development)],
          ['Project expenses',money(account.cost)],['Pending payouts',money(account.due)],['Net profit',money(account.profit)]]}/>}
        <ProjectPay sale={sale} project={p}/>
        {sale.paidAt&&<button onClick={()=>go('invoices',sale.id)}>Payment history</button>}
      </>}
      {current==='Credentials'&&<>
        <h3>Secure project vault</h3>
        <p>Opening credentials is logged. The assigned developer can only access this vault while the project is submitted.</p>
        <VaultPanel key={p.id} remote={remote} id={p.id}/>
      </>}
      {current==='Delivery'&&<Delivery p={p} sale={sale} lead={l} choose={choose}/>}
      {current==='Bugs'&&<Issues p={p}/>}
      {current==='Activity'&&<><h3>Project history</h3>
        <ol className="axTimeline">{events.map((e,i)=><li key={i}><small>{dateText(e.date)}</small>{e.text}</li>)}</ol>
        {!events.length&&<p>No dated activity yet.</p>}</>}
    </article>
  </section>
}

export default function ProjectWorkspace({assign,delivery}){
  const {db,remote,focus,go,directory}=useAdmin()
  const [params,set]=useSearchParams()
  const create=useAssignment()
  const opened=useRef(false)
  const [filters,show]=useState(false)
  const [limit,more]=useState(12)
  const [query,search]=useState('')
  const f=Object.fromEntries(params)
  const all=projectIndex(db)
  const tests=new Map(directory.owners.filter(o=>o.test_at&&o.stage<6&&!db.s.deals.some(s=>s.id===o.sale&&s.testPayment)).map(o=>[o.sale,o]))
  for(const r of all){
    const test=tests.get(r.sale?.id)
    if(!test||r.sale.paidAt||r.sale.captured||r.sale.paymentHold||r.project)continue
    r.groups.Development=['Test purchases']
    r.testStage=test.stage
  }
  const group=groups.includes(f.group)?f.group:'Sales'
  const filtered=all.filter(r=>matchesProject(r,{...f,q:query}))
  const rows=filtered.filter(r=>r.groups[group])
  const tabs=['All',...sections[group],...(group==='Development'&&tests.size?['Test purchases']:[])]
  const stage=tabs.includes(f.stage)?f.stage:'All'
  const visible=stage==='All'?rows:rows.filter(r=>r.groups[group].includes(stage))
  const count=filterNames.filter(key=>f[key]).length
  const converted=(f.enquiry||f.record?.startsWith('web-'))&&by(db.a.enquiries,f.enquiry||f.record.slice(4))?.lead
  const record=focus?all.find(r=>r.project?.id===focus||r.sale?.id===focus):
    all.find(r=>r.id===f.record||(f.lead&&r.id==='lead-'+f.lead)||(f.deal&&r.sale?.id===f.deal)||
      (f.enquiry&&r.enquiry?.id===f.enquiry)||(converted&&r.id==='lead-'+converted))
  function update(values,scroll=false){
    const next=new URLSearchParams(params)
    for(const [k,v] of Object.entries(values))v?next.set(k,v):next.delete(k)
    next.delete('create')
    set(next,{replace:!scroll,state:{preserveAdminScroll:!scroll}})
  }
  const clear=Object.fromEntries(detailKeys.map(k=>[k,null]))
  const reset=Object.fromEntries(filterNames.map(k=>[k,null]))
  function openAssigned(){
    search('')
    update({...clear,...reset,group:'Sales',stage:'Assigned'},true)
  }
  useEffect(()=>{
    if(params.has('create')&&!opened.current&&remote?.project){
      opened.current=true
      update({})
      create(null,openAssigned)
    }
  },[params])
  function back(){
    if(focus)go('projects')
    else update(clear,true)
  }
  if(record)return <Details key={record.id} row={record} back={back} choose={panel=>update({panel})}
    panel={f.panel||(focus&&record.project?'Development':'Overview')} {...{delivery,assign,openAssigned}}/>
  if(focus||f.record||f.deal||f.enquiry||f.lead)return <div className="axCard"><p>This record has changed or is unavailable.</p><button onClick={back}>All projects</button></div>
  return <section className="axDesk">
    <div className="axTools">
      <label><Search/><input type="search" aria-label="Search projects" placeholder="Search projects" value={query} onChange={e=>search(e.target.value)}/></label>
      <button aria-label="Filters" aria-expanded={filters} onClick={()=>show(!filters)}><SlidersHorizontal/>{count||null}</button>
      {remote?.project&&<button className="acPrimary" onClick={()=>create(null,openAssigned)}><Plus/>New project</button>}
    </div>
    {filters&&<div className="axFilters">
      <label>Team<select value={f.team||''} onChange={e=>update({team:e.target.value})}>
        <option value="">All teams</option>{db.s.teams.map(t=><option key={t.id} value={t.id}>{t.name}</option>)}
      </select></label>
      {['Distributor','Partner','Developer'].map(role=>{
        const k=role.toLowerCase()
        const people=role==='Partner'?db.s.partners:db.a.users.filter(u=>u.role===role)
        return <label key={k}>{role}<select value={f[k]||''} onChange={e=>update({[k]:e.target.value})}>
          <option value="">All</option>{people.map(u=><option key={u.id} value={u.id}>{u.name}</option>)}
        </select></label>
      })}
      <label>Activity date<input type="date" value={f.date||''} onChange={e=>update({date:e.target.value})}/></label>
      <button aria-pressed={!!f.self} onClick={()=>update({self:f.self?null:'1'})}>Self-assigned</button>
      <button onClick={()=>{update(reset);search('')}}>Clear filters</button>
    </div>}
    <div className="axSticky">
      <Tabs options={groups} value={groups.indexOf(group)} onChange={i=>{more(12);update({group:groups[i],stage:null})}}/>
      <Tabs options={tabs.map(k=>k+' · '+(k==='All'?rows.length:rows.filter(r=>r.groups[group].includes(k)).length))}
        value={tabs.indexOf(stage)} onChange={i=>{more(12);update({stage:tabs[i]})}}/>
    </div>
    <div className="axCaption">
      <select aria-label="Jump to status" value={stage} onChange={e=>{more(12);update({stage:e.target.value})}}>
        {tabs.map(k=><option key={k} value={k}>{k==='All'?group:k} · {k==='All'?rows.length:rows.filter(r=>r.groups[group].includes(k)).length}</option>)}
      </select>
      {group==='Sales'&&<button onClick={()=>go('leads')}>Salon directory <ChevronRight/></button>}
      {group==='Development'&&<VaultRequests remote={remote}/>}
    </div>
    <div className="axGrid">{visible.slice(0,limit).map(r=><Record key={r.id} row={r} group={group} assign={assign} openAssigned={openAssigned}
      open={()=>update({record:r.id,panel:group==='Development'&&r.project?'Development':group==='Delivered'?'Delivery':null},true)}/>)}</div>
    {!visible.length&&<div className="axEmpty"><Store/><strong>No matching projects</strong>
      <button onClick={()=>{search('');update({...reset,stage:null})}}>Show all {group.toLowerCase()}</button></div>}
    {visible.length>limit&&<button onClick={()=>more(limit+12)}>Show more ({visible.length-limit})</button>}
  </section>
}
