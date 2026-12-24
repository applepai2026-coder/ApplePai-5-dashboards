import {MonthTotal,useProgress} from '../SaleProgress'
import {balance} from '../saleStatus'
import ProjectBatch from '../ProjectBatch'
import {periodOffset} from '../tabOffsets'
import {useState,useEffect,useRef,useCallback} from 'react'
import {ArrowUpRight,Phone,MessageCircle,MapPin,ChevronRight,ChevronLeft,Plus,Store,CalendarDays,Pause,Play} from 'lucide-react'
import {useReducedMotion} from 'motion/react'
import {Tabs,SharePayment} from '../ProjectUI'
import {day,money} from './data'
import {mobile} from '../mobile'
import {portfolio,buckets,projectOrder,homeBucket,homeOrder,inPeriod,earnings,labels,totals} from './portfolio.js'


export function Period({value,set}){
 const year=value.length===4
 return <div className="dsPeriod" ref={periodOffset}><Tabs value={+year} options={['Monthly','Yearly']} onChange={i=>set(i?value.slice(0,4):year?value+day().slice(4,7):value)}/>
 <label><CalendarDays size={16}/>{year?<select aria-label="Select year" value={value} onChange={e=>set(e.target.value)}>{Array.from({length:15},(_,i)=><option key={i}>{+day().slice(0,4)-i}</option>)}</select>:<input aria-label="Select month" type="month" value={value} onChange={e=>e.target.value&&set(e.target.value)}/>}</label></div>
}
export function Chart({rows,period}){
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
export function Summary({rows,period,onSelect,personal}){
 const [index,set]=useState(0),rail=useRef(null)
 const reduce=useReducedMotion()
 const names=personal?['My earnings','Pending','Paid']:labels
 const sums=personal?[personal.earned,personal.pending,personal.received]:totals(earnings(rows,period))
 const [paused,pause]=useState(false)
 const slides=!!onSelect
 const go=useCallback(i=>{
   const el=rail.current
   el.scrollTo({left:el.clientWidth*((i+3)%3),behavior:reduce?'instant':'smooth'})
 },[reduce])
 useEffect(()=>{
   if(!slides||paused||reduce)return
   const el=rail.current,card=el.parentElement
   let timer
   const stop=()=>clearInterval(timer)
   function restart(){
     stop()
     if(document.hidden)return
     timer=setInterval(()=>{
       if(!el.clientWidth||card.matches(':active')||card.querySelector(':focus-visible'))return
       go(Math.round(el.scrollLeft/el.clientWidth)+1)
     },4000)
   }
   const events=['pointerup','pointercancel','click','wheel','focusout']
   events.forEach(event=>card.addEventListener(event,restart))
   document.addEventListener('visibilitychange',restart)
   restart()
   return ()=>{
     stop()
     events.forEach(event=>card.removeEventListener(event,restart))
     document.removeEventListener('visibilitychange',restart)
   }
 },[slides,paused,reduce,go])
 return <section className="dsHero" aria-label={personal?'My summary':'Distributor summary'}>
 <div className="dsRail" ref={rail} onScroll={e=>set(Math.round(e.currentTarget.scrollLeft/e.currentTarget.clientWidth))}>
 <div className={personal?'dsNumbers dsPersonal':'dsNumbers'}>{(personal?[0,1,2]:[0,1,3,2,4]).map(i=><div key={i}><small>{names[i]}</small><strong>{money(sums[i])}</strong></div>)}</div>
 {onSelect&&<><Chart rows={rows} period={period}/><div className="dsCounts"><strong>Project activity</strong>{[1,2,6].map(k=><button key={k} onClick={()=>onSelect(k)}>{buckets[k]}<b>{rows.filter(x=>homeBucket(x.bucket)===k).length}</b><ArrowUpRight size={17}/></button>)}</div></>}
 </div>
 {onSelect&&<div className="dsDots"><button aria-label="Previous slide" onClick={()=>go(index-1)}><ChevronLeft size={17}/></button>{['Earnings','Performance','Projects'].map((s,i)=><button key={s} aria-label={s+' slide'} aria-pressed={index===i} onClick={()=>go(i)}><i/></button>)}<button aria-label="Next slide" onClick={()=>go(index+1)}><ChevronRight size={17}/></button>
 {!reduce&&<button className="dsAutoplay" aria-label={paused?'Resume slideshow':'Pause slideshow'} onClick={()=>pause(v=>!v)}>{paused?<Play size={15}/>:<Pause size={15}/>}</button>}
 </div>}
 </section>
}
export function Contacts({person}){
 const n=mobile(person.phone)
 return n?<div className="dsContact"><a aria-label={'WhatsApp '+person.name} href={'https://wa.me/91'+n} target="_blank" rel="noreferrer"><MessageCircle size={18}/></a><a aria-label={'Call '+person.name} href={'tel:+91'+n}><Phone size={17}/></a></div>:null
}
function visitNotes({visit}){
 return visit?.notes?<details><summary>Visit notes</summary><p>{visit.notes}</p></details>:null
}
function Card({r,act,remote,db,partner}){
 const {lead:l,status,rep,team,sale,payment:p,meeting,bucket:k,stage}=r
 const current=useProgress().byId.get(sale?.id)
 const location=[l.area,l.city].filter(Boolean).join(', ')||l.address
 const map=/^https:\/\/(?:maps\.app\.goo\.gl|(?:www\.|maps\.)?google\.com|goo\.gl)\//i.test(l.map)?l.map:'https://www.google.com/maps/search/?api=1&query='+encodeURIComponent([l.name,location,l.address].filter(Boolean).join(' '))
 const own=partner||!rep
 const needsStart=partner&&['Assigned','Accepted'].includes(r.task?.status)
 const action=(mode,label,primary=false)=><button className={'dBtn '+(primary?'primaryD':'')} onClick={()=>act(mode,r)}>{label}</button>
 return <article className="dsCard statusProject">
 <div className="dsBetween"><h3>{l.name}</h3><span className="dsBadge">{status}</span></div>
  {current&&<div className="orderPhase">{sale.testPayment?'Test · ':''}{current.stage}</div>}
 <div className="dsBetween"><div>{l.owner}<small>{l.phone}</small></div><Contacts person={l}/></div>
 <div className="dsBetween dsLocation"><a className="dsMap" href={map} target="_blank" rel="noreferrer"><MapPin size={15}/>{location||'Map location'} <ArrowUpRight size={14}/></a>
 {partner?<button className="dBtn" onClick={()=>partner.details(r)}>Salon details</button>:act&&<button className="dBtn" onClick={()=>act('details',r)}>Salon details</button>}
 </div>
 {!partner&&rep&&<strong className="dsBy">{rep.name} · {team?.name}</strong>}
 {meeting&&<small>Meeting · {meeting.date} · {meeting.time}</small>}
 <details><summary>Project details</summary>
 <small>{l.address||location} · {l.branches||1} branch(es)</small>
 {sale?.paidAt&&<small>Purchased · {String(sale.paidAt).slice(0,10)}</small>}
 {visitNotes(r)}
 {l.rejectedAt&&<small>{l.rejection}</small>}
 {partner&&r.task&&<small>Due · {r.task.date} · {r.task.priority} priority</small>}
 </details>
 {partner&&p&&(sale?.captured||sale?.paidAt)&&<div className="dsSplit">{sale.paidAt&&!p.lockReason?<div className="dsBetween"><b>Pending {money(Math.max(0,p.partnerEligible-p.partnerPaid))}</b><b>Paid {money(p.partnerPaid)}</b></div>:p.lockReason||'Awaiting payment confirmation'}</div>}
 {!partner&&p&&(sale?.captured||sale?.paidAt)&&<div className="dsSplit">{[[db.profile.name||'You',p.amount,p.paid],...(rep?[[rep.name,p.partnerAmount,p.partnerPaid]]:[])].map(([name,total,n],i)=><div className="dsBetween" key={i}><span>{name}</span><b>{n>=total?'Paid '+money(n):p.lockReason?'Locked '+money(total-n):'Pending '+money(total-n)}</b></div>)}
 {p.lockReason?<small>{p.lockReason}</small>:!sale.paidAt&&<small>Awaiting Admin payment confirmation</small>}</div>}
 {sale?.ownerRequired&&sale.paidAt&&own&&<SharePayment remote={remote} sale={sale} number={'91'+mobile(l.phone)}/>}
 {act&&<div className="dsButtons">
 {k===0&&<>{action('self','Assign to self',true)}{action('partner','Assign to partner')}</>}

 {own&&(k===1||needsStart)&&action('start','Start project',true)}
 {own&&[2,7,8,9].includes(k)&&!needsStart&&!sale&&<>
 {stage===1&&action('meeting','Schedule meeting',true)}
 {meeting&&<>{action('stage','Mark visited',true)}{action('meeting','Reschedule')}</>}
 {!meeting&&stage===3&&action('Negotiation','Negotiating')}
 {!meeting&&stage>1&&(k===8?action('quote','Ready for payment',true):action('Interested','Interested',true))}
 {!meeting&&[3,4].includes(stage)&&action('Not interested','Not interested')}
 </>}
 {k===3&&sale.status==='Pending'&&<button disabled className="dBtn">Registration · Awaiting approval</button>}
 {k===3&&sale.status==='Approved'&&!sale.paidAt&&<SharePayment remote={remote} sale={sale} number={'91'+mobile(l.phone)}/>}
 {own&&[2,3,7,8,9].includes(k)&&!sale?.paidAt&&action('reject','Reject project')}
 </div>}
 </article>
}
export function Cards({rows,act,...props}){
 return rows.length?<ProjectBatch rows={rows} className="dsGrid">{r=><Card key={r.lead.id} r={r} act={act} {...props}/>}</ProjectBatch>:<div className="dsEmpty"><Store size={22}/>No projects in this view</div>
}

const prompts={details:'Salon details',create:'Add new project',partner:'Assign to partner',meeting:'Schedule meeting',stage:'Mark visited',reject:'Reject project',quote:'Ready for payment'}
const subnames={1:['Partner assigned','Self assigned'],2:['Partner projects','Self projects'],3:['Partner projects','Self projects'],4:['Partner completed','Self completed'],5:['Partner paid','Self paid'],6:['Partner rejected','Self rejected']}
function ReferralCards({rows}){
 return rows.length?<ProjectBatch rows={rows} className="dsGrid">{x=><article key={x.id} className="dsCard statusProject">
 <div className="dsBetween"><h3>{x.salon}</h3><span className="dsBadge">{x.status===2?'Paid':'Pending'}</span></div>
 <div className="orderPhase">{x.test?'Test · ':''}{x.stage}</div>
 <strong>Outstanding · {money(balance(x.amount,x.received))}</strong>
 <details><summary>Project details</summary><small>Referred by {x.sponsor} · {String(x.paidAt).slice(0,10)}</small>
 <small>Your share {money(x.amount||0)} · Paid {money(x.received||0)}</small></details>
 </article>}</ProjectBatch>:<div className="dsEmpty">No projects in this view</div>
}
const repDue=r=>balance(r.payment?.partnerAmount,r.payment?.partnerPaid)
const distDue=r=>balance(r.payment?.amount,r.payment?.paid)
export function SalesPortfolio({overview=false,create=false,db,remote,go,partner}){
 const offset=partner?1:0,order=(overview?homeOrder:projectOrder).slice(offset)
 const group=row=>overview?homeBucket(row.bucket):row.bucket
 const [period,set]=useState(day().slice(0,7)),[bucket,pick]=useState(offset),[side,select]=useState(0)
 const [dialog,open]=useState(null),[error,fail]=useState(''),[busy,wait]=useState(false),[query,find]=useState('')
 const ref=useRef(null),section=useRef(null),lock=useRef(false),reduce=useReducedMotion()
 const all=portfolio(db,!!partner)
 const rows=overview?inPeriod(all,period):all
 const ready=rows.filter(r=>r.bucket===3)
 const {owners,byId}=useProgress()
 const [view,show]=useState(''),[channel,choose]=useState(0),[month,change]=useState('')
 const purchased=all.filter(r=>r.sale?.paidAt&&r.sale.status==='Approved'&&!r.sale.paymentHold&&!r.sale.referrer)
 const referred=owners.filter(o=>o.status>0&&!o.hold)
 const pending=purchased.filter(r=>(r.sale.handoverVerified||byId.get(r.sale.id)?.verifiedAt)&&(repDue(r)+(partner?0:distDue(r)))>0)
 const outstanding=referred.filter(o=>o.verified&&balance(o.amount,o.received)>0)
 const channels=partner?['Owners','Self']:['Partners','Owners','Self']
 function grouped(name,page){
   if(name==='Owners')return page==='Pending'?outstanding:referred
   return (page==='Pending'?pending:purchased).filter(r=>name==='Self'?(partner||!r.rep):!!r.rep)
 }
 function shortcut(page){
   show(page);choose(Math.max(0,channels.findIndex(n=>grouped(n,page).length)));find('')
   requestAnimationFrame(()=>section.current?.scrollIntoView({block:'start'}))
 }
 const completed=all.filter(r=>r.bucket===4&&!r.sale.referrer&&String(r.sale.paidAt||'').startsWith(month))
 const upstream=referred.filter(o=>o.status===1&&String(o.paidAt).startsWith(month))
 const visible=bucket===4?completed:rows.filter(r=>group(r)===bucket)
 const ownerView=partner&&bucket===4&&!side
 const selected=visible.filter(r=>partner||+!r.rep===side)
 const ownTotal=ownerView?upstream.reduce((n,x)=>n+balance(x.amount,x.received),0):selected.reduce((n,r)=>n+(partner?repDue(r):distDue(r)),0)
 const teamTotal=partner?0:selected.reduce((n,r)=>n+repDue(r),0)
 const matches=visible.filter(r=>(partner||!bucket||+!r.rep===side)&&[r.lead.name,r.lead.owner,r.lead.phone,r.lead.area,r.lead.city,partner?null:r.rep?.name].join(' ').toLowerCase().includes(query.trim().toLowerCase()))
 function jump(k,list=rows,own){
  show('');pick(k);find('');select(own===undefined?+!list.some(r=>group(r)===k&&r.rep):+own)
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
   if(['Negotiation','Interested','Not interested','stage'].includes(mode)){args.action='stage';args.status=mode==='stage'?'Visited':mode}
   if(!remote?.project)throw Error('Sign in to change projects.')
   const result=await remote.project(args)
   const next=portfolio(result.data,!!partner)
   const moved=next.find(r=>mode==='create'?mobile(r.lead.phone)===mobile(data.phone):r.lead.id===args.id)
   if(dialog)ref.current.close()
   if(moved){
    if(overview&&!inPeriod([moved],period).length)set(day().slice(0,period.length))
    jump(group(moved),next,!moved.rep)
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
 <div className="dsBetween dsHead"><h1>{partner?'Home':'Overview'}</h1><div className="dsQuick">
 <button className="dsReady" onClick={()=>jump(3)}>Ready projects <b>{ready.length}</b></button>
 <button className="dsReady" aria-pressed={view==='Sales'} onClick={()=>shortcut('Sales')}>Sales <b>{purchased.length+referred.length}</b></button>
 <button className="dsReady" aria-pressed={view==='Pending'} onClick={()=>shortcut('Pending')}>Pending <b>{pending.length+outstanding.length}</b></button></div></div>
 <Period value={period} set={v=>{set(v);select(0)}}/>
 <Summary personal={partner?.statement(period)} rows={rows} period={period} onSelect={k=>jump(k)}/>
 </>}
 <section ref={section} className="dsQueue">
 {view?<><div className="dsBetween"><h2>{view}</h2><button className="dBtn" onClick={()=>show('')}>Back to projects</button></div>
 <div className="dsTabStack"><Tabs value={channel} onChange={choose} options={channels.map(n=>n+' · '+grouped(n,view).length)}/></div>
 {channels[channel]==='Owners'?<ReferralCards rows={grouped('Owners',view)}/>:<Cards key={view+channel} rows={grouped(channels[channel],view)} act={act} {...{db,remote,partner}}/>}
 </>:<>
 <div className="dsBetween"><h2>{overview?'Projects':'Project status'}</h2>{partner?<button className="dBtn" onClick={()=>go('Opportunities')}>My sales</button>:<button className="dBtn primaryD" onClick={()=>act('create')}><Plus size={16}/>Add new project</button>}</div>
 <div className="dsTabStack">
 <Tabs value={order.indexOf(bucket)} options={order.map(i=>buckets[i]+' · '+(i===4?completed.length+(partner?upstream.length:0):rows.filter(r=>group(r)===i).length))} onChange={k=>jump(order[k])}/>
 {partner&&bucket===4&&<div className="dsSub"><Tabs value={side} onChange={select} options={['Owners · '+upstream.length,'Self · '+completed.length]}/></div>}
 {!partner&&bucket>0&&<div className="dsSub"><Tabs value={side} onChange={select} options={(subnames[bucket]||subnames[2]).map((s,i)=>s+' · '+visible.filter(r=>+!r.rep===i).length)}/></div>}
 </div>
 {bucket===4&&<MonthTotal month={month} change={change} label="Outstanding commissions" amount={ownTotal+teamTotal} count={ownerView?upstream.length:selected.length}>
 {!partner&&!side&&<span>You {money(ownTotal)} · Partners {money(teamTotal)}</span>}</MonthTotal>}
 <input type="search" aria-label="Find project"  placeholder={partner?"Search salon, owner, mobile or area":"Search salon, owner, mobile or partner"} value={query} onChange={e=>find(e.target.value)}/>
 {error&&!dialog&&<p role="alert">{error}</p>}
 {ownerView?<ReferralCards rows={upstream.filter(o=>[o.salon,o.sponsor].join(' ').toLowerCase().includes(query.trim().toLowerCase()))}/>:<div inert={busy||undefined}><Cards key={JSON.stringify([bucket,side,query])} rows={matches} act={act} {...{db,remote,partner}}/></div>}
 </>}
 </section>
 <dialog className="apDialog" ref={ref} onClose={()=>open(null)} onCancel={e=>busy&&e.preventDefault()} aria-label={prompts[mode]}>
 {mode==='details'?<div className="pjForm"><strong>{dialog.row.lead.name}</strong>
 {['owner','phone','address','area','city','branches','notes'].map(key=>dialog.row.lead[key]&&<div key={key}>{key[0].toUpperCase()+key.slice(1)} · {dialog.row.lead[key]}</div>)}
 <button onClick={()=>ref.current.close()}>Close</button></div>:dialog&&<form className="pjForm" onSubmit={e=>{e.preventDefault();run(mode,dialog.row,Object.fromEntries(new FormData(e.currentTarget)))}}>
 <strong>{prompts[mode]}</strong>{dialog.row?.lead.name}
 {mode==='create'&&<>{[['name','Salon name'],['owner','Owner'],['phone','Mobile number'],['city','City'],['area','Area'],['map','Google Maps link (optional)'],['branches','Branches']].map(([k,label])=><label key={k}>{label}<input name={k} type={k==='map'?'url':k==='phone'?'tel':k==='branches'?'number':'text'} pattern={k==='phone'?'[6-9][0-9]{9}':undefined} maxLength={k==='map'?500:140} min="1" defaultValue={k==='branches'?1:''} required={k!=='map'}/></label>)}</>}
 {mode==='partner'&&<>{partners.length?<label>Partner<select name="seller" defaultValue="" required><option value="" disabled>Choose partner</option>{partners.map(p=><option value={p.id} key={p.id}>{p.name} · {db.teams.find(t=>t.id===p.team)?.name}</option>)}</select></label>:<button type="button" onClick={()=>go('Partners')}>Add an active partner first</button>}</>}
 {['meeting','partner'].includes(mode)&&<label>{mode==='meeting'?'Meeting date':'Assignment deadline'}<input name="date" type="date" min={day()} defaultValue={dialog.row.meeting?.date>=day()?dialog.row.meeting.date:day()} required/></label>}
 {mode==='meeting'&&<label>Time<input type="time" name="time" defaultValue={dialog.row.meeting?.time} required/></label>}
 {mode==='stage'&&<label>Visit notes<textarea required name="notes" maxLength={1500}/></label>}
 {mode==='quote'&&<><label>Agreed scope<textarea name="scope" defaultValue="Salon CRM · Admin, Manager, Staff and public website" required/></label><label><input type="checkbox" required/> Owner agreed to branch pricing (₹38,000 / ₹60,000 / ₹70,000) plus a required domain and selected add-ons. Request Admin approval for the registration link.</label></>}
 {mode==='reject'&&<label>Rejection closes this project and disables any unpaid link. Give a reason<textarea required name="reason" maxLength={600}/></label>}
 {error&&<p role="alert">{error}</p>}
 <button disabled={busy||mode==='partner'&&!partners.length}>{busy?'Saving…':mode==='reject'?'Confirm rejection':mode==='quote'?'Request approval':prompts[mode]}</button>
 <button type="button" className="apQuiet" disabled={busy} onClick={()=>ref.current.close()}>Cancel</button>
 </form>}</dialog>
 </div>
}
