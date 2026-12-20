import {useState,useEffect,useRef} from 'react'
import {ArrowUpRight,Phone,MessageCircle,MapPin,ChevronRight,ChevronLeft,Plus,Users,Store,CalendarDays,Wallet,ChartNoAxesCombined} from 'lucide-react'
import {useReducedMotion} from 'motion/react'
import {useDesk} from './Workspace'
import {Tabs,SharePayment} from '../ProjectUI'
import {day,money} from './data'
import {mobile} from '../mobile'
import {exportRows} from '../financeRules'
import {portfolio,buckets,inPeriod,earnings,labels,totals} from './portfolio.js'
import {ResetAccess} from '../ManageAccess'


function Period({value,set}){
 const year=value.length===4
 return <div className="dsPeriod"><Tabs value={+year} options={['Monthly','Yearly']} onChange={i=>set(i?value.slice(0,4):year?value+day().slice(4,7):value)}/>
 <label><CalendarDays size={16}/>{year?<select aria-label="Select year" value={value} onChange={e=>set(e.target.value)}>{Array.from({length:15},(_,i)=><option key={i}>{+day().slice(0,4)-i}</option>)}</select>:<input aria-label="Select month" type="month" value={value} onChange={e=>e.target.value&&set(e.target.value)}/>}</label></div>
}
function Chart({rows,period}){
 const monthly=period.length>4
 const points=Array.from({length:monthly?5:12},(_,i)=>{
   const matches=date=>date?.startsWith(period)&&(monthly?Math.floor((+date.slice(8,10)-1)/7):+date.slice(5,7)-1)===i
   return [rows.filter(r=>matches(r.lead.assignedAt||r.lead.created)).length,rows.filter(r=>matches(r.sale?.paidAt)).length]
 })
 const max=Math.max(1,...points.flat())
 return <div className="dsChart">
 <div className="dsBetween"><strong>Sales performance</strong><small>{period}</small></div>
 <div className="dsLegend">● Projects <span>● Confirmed sales</span></div>
 <div className="dsBars">{points.map(([n,m],i)=>{
 const date=monthly?'W'+(i+1):'JFMAMJJASOND'[i]
 return <div key={i} aria-label={date+' · '+n+' projects, '+m+' sales'} title={n+' projects · '+m+' sales'}>
 <b>{n||m?n+'/'+m:''}</b><div><i style={{height:n/max*100+'%'}}/><i style={{height:m/max*100+'%'}}/></div><small>{date}</small></div>
 })}</div></div>
}
function Summary({rows,period,onSelect}){
 const [index,set]=useState(0),rail=useRef(null)
 const reduce=useReducedMotion()
 const sums=totals(earnings(rows,period))
 function go(i){rail.current.scrollTo({left:rail.current.clientWidth*((i+3)%3),behavior:reduce?'instant':'smooth'})}
 return <section className="dsHero" aria-label="Distributor summary">
 <div className="dsRail" ref={rail} onScroll={e=>set(Math.round(e.currentTarget.scrollLeft/e.currentTarget.clientWidth))}>
 <div className="dsNumbers">{[0,1,3,2,4].map(i=><div key={i}><small>{labels[i]}</small><strong>{money(sums[i])}</strong></div>)}</div>
 {onSelect&&<><Chart rows={rows} period={period}/><div className="dsCounts"><strong>Project activity</strong>{[1,2,6].map(k=><button key={k} onClick={()=>onSelect(k)}>{buckets[k]}<b>{rows.filter(x=>x.bucket===k).length}</b><ArrowUpRight size={17}/></button>)}</div></>}
 </div>
 {onSelect&&<div className="dsDots"><button aria-label="Previous slide" onClick={()=>go(index-1)}><ChevronLeft size={17}/></button>{['Earnings','Performance','Projects'].map((s,i)=><button key={s} aria-label={s+' slide'} aria-pressed={index===i} onClick={()=>go(i)}><i/></button>)}<button aria-label="Next slide" onClick={()=>go(index+1)}><ChevronRight size={17}/></button></div>}
 </section>
}
function Contacts({person}){
 const n=mobile(person.phone)
 return n?<div className="dsContact"><a aria-label={'WhatsApp '+person.name} href={'https://wa.me/91'+n} target="_blank" rel="noreferrer"><MessageCircle size={18}/></a><a aria-label={'Call '+person.name} href={'tel:+91'+n}><Phone size={17}/></a></div>:null
}
function visitNotes({visit}){
 return visit?.notes?<details><summary>Visit notes</summary><p>{visit.notes}</p></details>:null
}
function Card({r,act}){
 const {remote,db}=useDesk()
 const {lead:l,status,rep,team,sale,payment:p,meeting,bucket:k,stage}=r
 const location=[l.area,l.city].filter(Boolean).join(', ')||l.address
 const map=/^https:\/\/(?:maps\.app\.goo\.gl|(?:www\.|maps\.)?google\.com|goo\.gl)\//i.test(l.map)?l.map:'https://www.google.com/maps/search/?api=1&query='+encodeURIComponent([l.name,location,l.address].filter(Boolean).join(' '))
 const own=!rep
 const action=(mode,label,primary=false)=><button className={'dBtn '+(primary?'primaryD':'')} onClick={()=>act(mode,r)}>{label}</button>
 return <article className="dsCard">
 <div className="dsBetween"><h3>{l.name}</h3><span className="dsBadge">{status}</span></div>
 <div className="dsBetween"><div>{l.owner}<small>{l.phone}</small></div><Contacts person={l}/></div>
 <a className="dsMap" href={map} target="_blank" rel="noreferrer"><MapPin size={15}/>{location||'Map location'} <ArrowUpRight size={14}/></a>
 {rep&&<strong className="dsBy">{rep.name} · {team?.name}</strong>}
 {meeting&&<small>Meeting · {meeting.date} · {meeting.time}</small>}
 {visitNotes(r)}
 {l.rejectedAt&&<small>{l.rejection}</small>}
 {p&&(sale?.captured||sale?.paidAt)&&<div className="dsSplit">{[[db.profile.name||'You',p.amount,p.paid],...(rep?[[rep.name,p.partnerAmount,p.partnerPaid]]:[])].map(([name,total,n],i)=><div className="dsBetween" key={i}><span>{name}</span><b>{n>=total?'Paid '+money(n):'Pending '+money(total-n)}</b></div>)}
 {!sale.paidAt&&<small>Awaiting Admin payment confirmation</small>}</div>}
 {act&&<div className="dsButtons">
 {k===0&&<>{action('self','Assign to self',true)}{action('partner','Assign to partner')}</>}
 {own&&k===1&&action('start','Start project',true)}
 {own&&k===2&&!sale&&<>
 {stage===1&&action('meeting','Schedule meeting',true)}
 {meeting&&<>{action('stage','Mark visited',true)}{action('meeting','Reschedule')}</>}
 {!meeting&&stage>1&&(stage===4?action('quote','Ready for payment',true):action('Interested','Interested',true))}
 {!meeting&&[3,4].includes(stage)&&action('Not interested','Not interested')}
 </>}
 {k===3&&sale.status==='Pending'&&<button disabled className="dBtn">Payment link · Awaiting approval</button>}
 {k===3&&sale.status==='Approved'&&!sale.paidAt&&<SharePayment remote={remote} sale={sale} number={'91'+mobile(l.phone)}/>}
 {own&&[2,3].includes(k)&&!sale?.paidAt&&action('reject','Reject project')}
 </div>}
 </article>
}
function Cards({rows,act}){
 return rows.length?<div className="dsGrid">{rows.map(r=><Card key={r.lead.id} r={r} act={act}/>)}</div>:<div className="dsEmpty"><Store size={22}/>No projects in this view</div>
}

const prompts={create:'Add new project',partner:'Assign to partner',meeting:'Schedule meeting',stage:'Mark visited',reject:'Reject project',quote:'Ready for payment'}
const subnames={1:['Partner assigned','Self assigned'],2:['Partner projects','Self projects'],3:['Partner projects','Self projects'],4:['Partner completed','Self completed'],5:['Partner paid','Self paid'],6:['Partner rejected','Self rejected']}
export function Portfolio({overview=false,create=false}){
 const {db,remote,go}=useDesk()
 const [period,set]=useState(day().slice(0,7)),[bucket,pick]=useState(0),[side,select]=useState(0)
 const [dialog,open]=useState(null),[error,fail]=useState(''),[busy,wait]=useState(false),[query,find]=useState('')
 const ref=useRef(null),section=useRef(null),lock=useRef(false),reduce=useReducedMotion()
 const all=portfolio(db)
 const rows=overview?inPeriod(all,period):all
 const ready=rows.filter(r=>r.bucket===3)
 const visible=rows.filter(r=>r.bucket===bucket)
 const matches=visible.filter(r=>(!bucket||+!r.rep===side)&&[r.lead.name,r.lead.owner,r.lead.phone,r.rep?.name].join(' ').toLowerCase().includes(query.trim().toLowerCase()))
 function jump(k,list=rows,own){
  pick(k);find('');select(own===undefined?+!list.some(r=>r.bucket===k&&r.rep):+own)
  requestAnimationFrame(()=>section.current?.scrollIntoView({block:'start',behavior:reduce?'instant':'smooth'}))
 }
 async function run(mode,row,data={}){
  if(lock.current)return
  lock.current=true;wait(true);fail('')
  try{
   const args={...data,id:row?.lead.id,action:mode}
   if(mode==='create')args.seller='unassigned'
   if(['self','partner'].includes(mode)){
     args.action='assign'
     args.seller=data.seller||'self'
     args.team=db.partners.find(r=>r.id===args.seller)?.team||row.lead.team
   }
   if(['Interested','Not interested','stage'].includes(mode)){args.action='stage';args.status=mode==='stage'?'Visited':mode}
   if(!remote?.project)throw Error('Sign in as a distributor to change projects.')
   const result=await remote.project(args)
   const next=portfolio(result.data)
   const moved=next.find(r=>mode==='create'?mobile(r.lead.phone)===mobile(data.phone):r.lead.id===args.id)
   if(dialog)ref.current.close()
   if(moved){
    if(overview&&!inPeriod([moved],period).length)set(day().slice(0,period.length))
    jump(moved.bucket,next,!moved.rep)
   }
  }catch(e){fail(e.status===409?'The project changed or has payment activity. Refresh and check before trying again.':e.message)}
  finally{lock.current=false;wait(false)}
 }
 function act(mode,row){
  if(busy)return
  fail('')
  if(!prompts[mode])return run(mode,row)
  open({mode,row});ref.current.showModal()
 }
 useEffect(()=>{if(create)act('create')},[create])
 const mode=dialog?.mode,partners=db.partners.filter(p=>p.status==='Active')
 return <div className="dsPortfolio">
 {overview&&<>
 <div className="dsBetween dsHead"><h1>Overview</h1><button className="dsReady" onClick={()=>jump(3)}>Ready projects <b>{ready.length}</b><ChevronRight size={14}/></button></div>
 <Period value={period} set={v=>{set(v);select(0)}}/>
 <Summary rows={rows} period={period} onSelect={k=>jump(k)}/>
 </>}
 <section ref={section} className="dsQueue">
 <div className="dsBetween"><h2>{overview?'Projects':'Project status'}</h2><button className="dBtn primaryD" onClick={()=>act('create')}><Plus size={16}/>Add new project</button></div>
 <Tabs value={bucket} options={buckets.map((s,i)=>s+' · '+rows.filter(r=>r.bucket===i).length)} onChange={k=>jump(k)}/>
 {bucket>0&&<div className="dsSub"><Tabs value={side} onChange={select} options={subnames[bucket].map((s,i)=>s+' · '+visible.filter(r=>+!r.rep===i).length)}/></div>}
 <input type="search" aria-label="Find project" placeholder="Search salon, owner, mobile or partner" value={query} onChange={e=>find(e.target.value)}/>
 {error&&!dialog&&<p role="alert">{error}</p>}
 <div inert={busy||undefined}><Cards rows={matches} act={act}/></div>
 </section>
 <dialog className="apDialog" ref={ref} onClose={()=>open(null)} onCancel={e=>busy&&e.preventDefault()} aria-label={prompts[mode]}>
 {dialog&&<form className="pjForm" onSubmit={e=>{e.preventDefault();run(mode,dialog.row,Object.fromEntries(new FormData(e.currentTarget)))}}>
 <strong>{prompts[mode]}</strong>{dialog.row?.lead.name}
 {mode==='create'&&<>{[['name','Salon name'],['owner','Owner'],['phone','Mobile number'],['city','City'],['area','Area'],['map','Google Maps link (optional)'],['branches','Branches']].map(([k,label])=><label key={k}>{label}<input name={k} type={k==='map'?'url':k==='phone'?'tel':k==='branches'?'number':'text'} pattern={k==='phone'?'[6-9][0-9]{9}':undefined} maxLength={k==='map'?500:140} min="1" defaultValue={k==='branches'?1:''} required={k!=='map'}/></label>)}</>}
 {mode==='partner'&&<>{partners.length?<label>Partner<select name="seller" defaultValue="" required><option value="" disabled>Choose partner</option>{partners.map(p=><option value={p.id} key={p.id}>{p.name} · {db.teams.find(t=>t.id===p.team)?.name}</option>)}</select></label>:<button type="button" onClick={()=>go('Partners')}>Add an active partner first</button>}</>}
 {['meeting','partner'].includes(mode)&&<label>{mode==='meeting'?'Meeting date':'Assignment deadline'}<input name="date" type="date" min={day()} defaultValue={dialog.row.meeting?.date>=day()?dialog.row.meeting.date:day()} required/></label>}
 {mode==='meeting'&&<label>Time<input type="time" name="time" defaultValue={dialog.row.meeting?.time} required/></label>}
 {mode==='stage'&&<label>Visit notes<textarea required name="notes" maxLength={1500}/></label>}
 {mode==='quote'&&<><label>Agreed scope<textarea name="scope" defaultValue="Salon CRM · Admin, Manager, Staff and public website" required/></label><label><input type="checkbox" required/> Owner agreed to ₹60,000. Request Admin approval for the payment link.</label></>}
 {mode==='reject'&&<label>Rejection closes this project and disables any unpaid link. Give a reason<textarea required name="reason" maxLength={600}/></label>}
 {error&&<p role="alert">{error}</p>}
 <button disabled={busy||mode==='partner'&&!partners.length}>{busy?'Saving…':mode==='reject'?'Confirm rejection':mode==='quote'?'Request approval':prompts[mode]}</button>
 <button type="button" className="apQuiet" disabled={busy} onClick={()=>ref.current.close()}>Cancel</button>
 </form>}</dialog>
 </div>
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
 <div className="dsModes">{[Wallet,ChartNoAxesCombined].map((Icon,i)=><button key={i} aria-pressed={view===i} onClick={()=>show(i)}><Icon size={19}/>{i?'Analytics':'Earnings'}</button>)}</div>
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
 const groups=['Started projects','Scheduled meeting','Visited','Interested','Not interested','Ready for payment','Completed projects','Paid projects','Rejected projects']
 const subsets=groups.map((_,i)=>rows.filter(r=>i===0?r.bucket===2:i<5?r.bucket===2&&r.stage===i+1:r.bucket===i-2))
 return <div className="dsPortfolio">
 <div className="dsButtons"><button className="dBtn primaryD" onClick={()=>show(type,row,true)}>{team?'Edit team':'Edit partner'}</button>
 {team?<button className="dBtn" onClick={()=>show('partners',{team:row.id},true)}>Add partner</button>:remote&&!remote.readOnly&&row.status==='Active'&&<>
 <button className="dBtn" onClick={()=>remote.inspect(row.id)}>View dashboard</button><ResetAccess remote={remote} user={row}/></>}</div>
 {team?<><Tabs value={tab} options={['Members','Sales analytics','Project status']} onChange={set}/>
 {tab===0?<Members members={db.partners.filter(p=>p.team===row.id&&p.status!=='Inactive')}/>:tab===1?<><Period value={period} set={change}/><Analytics rows={monthly} period={period}/></>:<>
 <Tabs value={filter} options={groups.map((g,i)=>g+' · '+subsets[i].length)} onChange={pick}/><Cards rows={subsets[filter]}/></>}</>:
 <><Period value={period} set={change}/><Analytics rows={monthly} period={period}/><h3>Project activity</h3><Cards rows={monthly}/>
 <PartnerActivity partner={row} period={period}/></>}
 </div>
}
