import {modesOffset} from '../tabOffsets'
import {useState} from 'react'
import {ChevronRight,Users,Wallet,ChartNoAxesCombined} from 'lucide-react'

import {useDesk} from './Workspace'
import {Tabs} from '../ProjectUI'
import {day,money} from './data'
import {exportRows} from '../financeRules'
import {portfolio,buckets,inPeriod,earnings,labels,totals} from './portfolio.js'
import {ResetAccess} from '../ManageAccess'


import {SalesPortfolio,Period,Chart,Summary,Contacts,Cards as ProjectCards} from './SalesPortfolio'
export function Portfolio(props){
 const {db,remote,go}=useDesk()
 return <SalesPortfolio {...{db,remote,go}} {...props}/>
}
function Cards({rows}){
 const {db}=useDesk()
 return <ProjectCards rows={rows} db={db}/>
}

function Analytics({rows,period}){
 const sums=totals(earnings(rows,period)),won=rows.filter(r=>r.sale?.paidAt?.startsWith(period)).length
 return <div className="dsCard"><Chart rows={rows} period={period}/>
 <div className="dsStats">{[['Projects',rows.length],['Confirmed sales',won],['Completion rate',rows.length?Math.round(100*won/rows.length)+'%':'—'],['Distributor earnings',money(sums[5])],['Partner earnings',money(sums[2]+sums[4])],['Pending',money(sums[1]+sums[2])]].map(([k,v])=><div key={k}><small>{k}</small><b>{v}</b></div>)}</div></div>
}
export function Earnings(){
 const {db}=useDesk()
 const [period,set]=useState(day().slice(0,7)),[view,show]=useState(0),[index,pick]=useState(0)
 const rows=inPeriod(portfolio(db),period),items=earnings(rows,period).filter(i=>i.values[index]>0)
 return <div className="dsPortfolio">
 <Period value={period} set={set}/><Summary rows={rows} period={period}/>
 <div className="dsModes" ref={modesOffset}>{[Wallet,ChartNoAxesCombined].map((Icon,i)=><button key={i} aria-pressed={view===i} onClick={()=>show(i)}><Icon size={19}/>{i?'Analytics':'Earnings'}</button>)}</div>
 {view?<Analytics rows={rows} period={period}/>:<>
 <Tabs value={index} onChange={pick} options={labels}/>
 <div className="dsBetween"><small>By earning date · {items.length} projects</small><button className="dLink" disabled={!items.length} onClick={()=>exportRows('Earnings-'+period,[['Date','Salon',...labels],...items.map(r=>[r.payment.earnedAt,r.lead.name,...r.values])])}>Download CSV</button></div>
 {items.map(r=><div className="dsCard dsBetween" key={r.lead.id}><div><strong>{r.lead.name}</strong><small>{r.payment.earnedAt} · {r.rep?.name||'Self assigned'}</small></div><b>{money(r.values[index])}</b></div>)}
 {!items.length&&<div className="dsEmpty">No matching earnings this period</div>}</>}
 </div>
}

function Members({members,editing=false}){
 const {db,show,commit,name}=useDesk()
 const [choice,set]=useState(null),[error,fail]=useState(''),[busy,wait]=useState(false)
 const rows=portfolio(db)
 async function apply(p,changes){
   wait(true);fail('')
   try{
    if(db.tasks.some(t=>t.partner===p.id&&!['Completed','Cancelled'].includes(t.status)))return fail('Reassign open tasks before changing this membership.')
    if(await commit('partners',{...p,...changes}))set(null)
    else fail('Unable to update membership. Refresh and try again.')
   }finally{wait(false)}
 }
 return <div className="dsGrid">{members.map(p=>{
 const assigned=rows.filter(r=>r.rep?.id===p.id)
 return <article className="dsCard" key={p.id}>
 <div className="dsBetween"><button type="button" className="dsPerson" onClick={()=>show('partners',p)}><span>{p.name.slice(0,1)}</span><div><b>{p.name}</b><small>{p.phone} · {name(p.team)}</small></div></button>
 <Contacts person={p}/></div>
 <div className="dsBetween"><button type="button" className="dLink" onClick={()=>show('partners',p)}>{assigned.length} assigned projects ›</button><span className="dsBadge">{p.status}</span></div>
 {p.status==='Active'&&<div className="dsButtons">
 <button type="button" className="dBtn" onClick={()=>{fail('');set({id:p.id})}}>Reassign team</button>
 {editing&&<button type="button" className="dBtn" onClick={()=>{fail('');set({id:p.id,remove:true})}}>Remove member</button>}
 </div>}
 {choice?.id===p.id&&<div className="dsChoice">{choice.remove?<><p>Disable access for {p.name}? Their sales history will be kept.</p><button type="button" className="dBtn" disabled={busy} onClick={()=>apply(p,{status:'Inactive'})}>Confirm removal</button></>:db.teams.length>1?<><label>Move to<select value={choice.team||''} onChange={e=>set({...choice,team:e.target.value})}><option value="">Choose team</option>{db.teams.filter(t=>t.id!==p.team).map(t=><option key={t.id} value={t.id}>{t.name}</option>)}</select></label><button type="button" className="dBtn" disabled={busy||!choice.team} onClick={()=>apply(p,{team:choice.team})}>Confirm move</button></>:<p>Create another team before reassigning.</p>}
 <button type="button" className="dLink" disabled={busy} onClick={()=>set(null)}>Cancel</button>{error&&<p role="alert">{error}</p>}</div>}
 </article>
 })}{!members.length&&<div className="dsEmpty">No members yet</div>}</div>
}
export function Directory({type}){
 const {db,show}=useDesk()
 const [query,set]=useState('')
 const rows=db[type].filter(t=>[t.name,t.area,t.phone].join(' ').toLowerCase().includes(query.trim().toLowerCase()))
 return <div className="dsPortfolio">
 {type==='partners'&&!db.teams.length&&<button className="dBtn primaryD" onClick={()=>show('teams',{},true)}>Create your first team</button>}
 <input type="search" aria-label={'Search '+type} placeholder={'Search '+type} value={query} onChange={e=>set(e.target.value)}/>
 {type==='partners'?<Members members={rows}/>:<div className="dsGrid">{rows.map(team=><button className="dsCard" key={team.id} onClick={()=>show('teams',team)}>
 <div className="dsBetween"><strong>{team.name}</strong><ChevronRight size={17}/></div>
 <div className="dsBetween"><span>{team.area}</span><span className="dsBadge"><Users size={15}/>{db.partners.filter(p=>p.team===team.id&&p.status==='Active').length} active</span></div>
 </button>)}{!rows.length&&<div className="dsEmpty">No teams found</div>}</div>}
 </div>
}
export function MemberEditor({team}){
 const {db}=useDesk()
 return <Members editing members={db.partners.filter(p=>p.team===team.id&&p.status==='Active')}/>
}
function PartnerActivity({partner,period}){
 const {db,name}=useDesk()
 const events=[]
 function add(date,lead,text){
   if(date?.startsWith(period))events.push({date:date.slice(0,10),title:name(lead),text})
 }
 for(const t of db.tasks)if(t.partner===partner.id)add(t.created,t.lead,'Assigned · '+t.status)
 for(const l of db.leads)if(l.seller===partner.id){
   add(l.saleStarted,l.id,'Started selling')
   add(l.rejectedAt,l.id,'Rejected · '+l.rejection)
 }
 for(const m of db.meetings)if(m.partner===partner.id)add(m.date,m.lead,'Meeting · '+m.time+' · '+m.status)
 for(const v of db.visits)if(v.partner===partner.id)add(v.actual||v.created,v.lead,[v.outcome,v.interest,v.notes].filter(Boolean).join(' · '))
 for(const sale of db.deals)if(sale.partner===partner.id){
   add(sale.created,sale.lead,'Conversion · '+sale.status)
   add(sale.paidAt,sale.lead,'Customer payment confirmed')
 }
 for(const e of db.history)if(e.partner===partner.id)add(e.date,e.lead,e.text)
 return <details className="dsCard"><summary>Activity history · {events.length}</summary>
 {events.sort((a,b)=>b.date.localeCompare(a.date)).map((e,i)=><div className="dEvent" key={i}><small>{e.date} · {e.title}</small>{e.text}</div>)}
 {!events.length&&<small>No activity recorded in this period.</small>}
 </details>
}
export function TeamDetail({row,type}){
 const {db,show,remote}=useDesk()
 const [tab,set]=useState(0),[filter,pick]=useState(0),[period,change]=useState(day().slice(0,7))
 const team=type==='teams'
 const rows=portfolio(db).filter(r=>team?r.lead.team===row.id:r.rep?.id===row.id)
 const monthly=inPeriod(rows,period)
 const groups=['Started projects','Scheduled meeting','Visited','Negotiating','Interested','Not interested','Ready for payment','Completed projects','Paid projects','Rejected projects']
 const subsets=[2,2,2,7,8,9,3,4,5,6].map((bucket,i)=>rows.filter(r=>r.bucket===bucket&&(!(i===1||i===2)||r.stage===i+1)))
 return <div className="dsPortfolio">
 <div className="dsButtons"><button className="dBtn primaryD" onClick={()=>show(type,row,true)}>{team?'Edit team':'Edit partner'}</button>
 {team?<button className="dBtn" onClick={()=>show('partners',{team:row.id},true)}>Add partner</button>:remote&&!remote.readOnly&&row.status==='Active'&&<>
 <button className="dBtn" onClick={()=>remote.inspect(row.id)}>View dashboard</button><ResetAccess remote={remote} user={row}/></>}</div>
 {team?<><div className="dsTabStack"><Tabs value={tab} options={['Members','Sales analytics','Project status']} onChange={set}/>
 {tab===2&&<Tabs value={filter} options={groups.map((g,i)=>g+' · '+subsets[i].length)} onChange={pick}/>}</div>
 {tab===0?<Members members={db.partners.filter(p=>p.team===row.id&&p.status!=='Inactive')}/>:tab===1?<><Period value={period} set={change}/><Analytics rows={monthly} period={period}/></>:<>
 <Cards rows={subsets[filter]}/></>}</>:
 <><Period value={period} set={change}/><Analytics rows={monthly} period={period}/><h3>Project activity</h3><Cards rows={monthly}/>
 <PartnerActivity partner={row} period={period}/></>}
 </div>
}
