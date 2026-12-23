import {useState,useEffect,useRef,useLayoutEffect,useMemo} from 'react'
import {Search,Plus,Wallet,CalendarDays,Store,ExternalLink,MessageCircle,Phone,Share2,ChevronRight,LockKeyhole} from 'lucide-react'
import {motion,LayoutGroup,useReducedMotion} from 'motion/react'
import {useId} from 'react'
import {exportRows} from './financeRules'
import {appUrl} from '../pwa'
import {mobile} from './mobile'
import {money,day} from './distributor/data'
import {businessDate,distributorAmounts,pipeline,stages} from './projectRules'
import './projects.css'

export function SiteActions(){
 const link=appUrl('/')
 return <div className="pjActions"><a href={link} target="_blank" rel="noreferrer"><ExternalLink/>Open ApplePai</a>
 <a href={'https://wa.me/?text='+encodeURIComponent('Explore ApplePai Salon CRM '+link)} target="_blank" rel="noreferrer"><Share2/>Share on WhatsApp</a></div>
}
export function Period({value,change}){
 return <div className="pjPeriod"><CalendarDays aria-hidden="true" size={17}/><select aria-label="Period type" value={value.length} onChange={e=>change(day().slice(0,+e.target.value))}>
 <option value="10">Day</option><option value="7">Month</option><option value="4">Year</option></select>
 {value.length===4?<select aria-label="Choose year" value={value} onChange={e=>change(e.target.value)}>{Array.from({length:12},(_,i)=><option key={i}>{Number(day().slice(0,4))-i}</option>)}</select>:
 <input aria-label="Reporting period" type={value.length===10?'date':'month'} value={value} onChange={e=>e.target.value&&change(e.target.value)}/>}</div>
}
export function Tabs({options,value,onChange}){
 const rail=useRef(null),group=useId(),reduce=useReducedMotion()
 useLayoutEffect(()=>{
   const el=rail.current,active=el.querySelector('[aria-pressed=true]')
   if(!active)return
   const align=()=>{el.scrollLeft=active.offsetLeft+(active.offsetWidth-el.clientWidth)/2}
   align()
   const observer=new ResizeObserver(align)
   observer.observe(el)
   return ()=>observer.disconnect()
 },[value])
 return <LayoutGroup id={group}><div className="pjTabs" ref={rail} role="group" aria-label="Filter results">{options.map((name,i)=>{
 const [label,count]=name.split(' · ')
 return <button type="button" key={label} aria-pressed={value===i} onClick={()=>onChange(i)}>
 {value===i&&<motion.i layoutId="selection" transition={reduce?{duration:0}:{type:'spring',stiffness:430,damping:37}} aria-hidden="true"/>}
 {label}{count!==undefined&&<span>{count}</span>}</button>
 })}</div></LayoutGroup>
}
export function MoneyCard({labels,values}){
 return <div className="pjBalance"><div className="pjMoney" data-size={labels.length}>
 <Wallet className="pjWallet" aria-hidden="true"/>
 {labels.map((l,i)=><div key={l}><span>{l}</span><strong>{money(values[i])}</strong></div>)}</div></div>
}
export function DistributorMoney({rows,leads,details}){
 const [period,set]=useState(day().slice(0,7)),[tab,pick]=useState(0)
 const items=rows.filter(p=>!p.lockReason&&p.earnedAt&&(!details||p.earnedAt.startsWith(period)))
 const labels=['Your total earning','Partners pending','Partners paid','Your net profit']
 const list=items.filter(p=>distributorAmounts([p])[tab]>0)
 return <>{details&&<Period value={period} change={set}/>}<MoneyCard labels={labels} values={distributorAmounts(items)}/>
 {details&&<><Tabs value={tab} onChange={pick} options={labels}/><div className="pjActions"><small>By eligibility date · Total includes partner shares.</small>
 <button disabled={!items.length} onClick={()=>exportRows('Distributor-'+period,[['Salon','Date',...labels,'Own paid','Own pending'],...items.map(r=>[leads.find(l=>l.id===r.lead)?.name,r.earnedAt,...distributorAmounts([r]),r.paid,r.eligible-r.paid])])}>Download statement</button></div>
 {list.map(p=><div className="pjLine" key={p.id}><span>{leads.find(l=>l.id===p.lead)?.name} · {p.earnedAt}</span><b>{money(distributorAmounts([p])[tab])}</b></div>)}
 {!list.length&&<p>No matching earnings for this period.</p>}</>}</>
}
export function downloadStatement(rows,leads,period){
 exportRows('Partner-'+period,[['Salon','Date','Earned INR','Paid INR','Pending INR','Reference'],...rows.map(r=>[leads.find(l=>l.id===r.lead)?.name,r.earnedAt||r.created,r.partnerEligible,r.partnerPaid,Math.max(0,r.partnerEligible-r.partnerPaid),r.partnerReference])])
}
export function VaultPanel({remote,id}){
 const box=useRef(null), sequence=useRef(0)
 const [data,set]=useState(null),[error,fail]=useState(''),[busy,wait]=useState(false),[message,tell]=useState('')
 const admin=remote?.me.role==='Admin'
 function clear(){
   sequence.current++
   set(null);fail('');tell('');wait(false)
 }
 useEffect(()=>{
   if(!data||data.disabled||data.exists&&!data.value)return
   const hide=()=>box.current?.close()
   const timeout=setTimeout(hide,120000)
   const visibility=()=>{if(document.hidden)hide()}
   document.addEventListener('visibilitychange',visibility)
   return ()=>{clearTimeout(timeout);document.removeEventListener('visibilitychange',visibility)}
 },[data?.value,data?.exists,id])
 useEffect(()=>{box.current?.close();clear()},[id])
 if(!remote?.vault)return null
 async function run(action,value){
   const ticket=++sequence.current
   wait(true);fail('');tell('')
   try{
     const result=await remote.vault(id,action,value,data?.version??null)
     if(ticket!==sequence.current||!box.current?.open)return
     if(document.hidden){box.current.close();return}
     if(result.disabled){set(result);return}
     if(action==='write'||action==='request'){
       set(null)
       tell(action==='write'?'Credentials saved':'Reset requested')
       const status=await remote.vault(id,'status')
       if(ticket===sequence.current)set(status)
     }else set(action==='read'?{...data,...result}:result)
   }catch(e){if(ticket===sequence.current)fail(e.message)}
   finally{if(ticket===sequence.current)wait(false)}
 }
 return <><button className="pjBtn" type="button" onClick={()=>{box.current.showModal();run('status')}}><LockKeyhole/>Project credentials</button>
 <dialog ref={box} className="apDialog" aria-label="Project credentials" onClose={clear}>
 <strong>Project credentials · {id}</strong>
 {data?.disabled?<p>Secure storage is unavailable. Do not enter passwords here.</p>:data&&<>
 {data.exists&&<p>{data.requested?'Reset requested · awaiting Admin':'Credentials stored'} {data.changed&&' · '+new Date(data.changed).toLocaleDateString('en-IN')}</p>}
 {data.exists&&!data.value&&<button disabled={busy} onClick={()=>run('read')}>{admin?'Reveal credentials':'View and edit credentials'}</button>}
 {!admin&&data.exists&&!data.requested&&<button disabled={busy} onClick={()=>run('request')}>Request reset</button>}
 {(!data.exists||data.value)&&<form className="pjForm" onSubmit={e=>{e.preventDefault();run('write',e.currentTarget.elements.secret.value)}}>
 <label>Provider, username and project credentials<textarea autoComplete="off" spellCheck={false} name="secret" defaultValue={data.value} required maxLength={6000} rows={7}/></label>
 <select aria-label="Add provider" value="" onChange={e=>{
   const field=e.target.form.elements.secret
   field.value+=(field.value?'\n\n':'')+e.target.value+'\nUsername · \nPassword · '
   field.focus();field.setSelectionRange(field.value.length,field.value.length)
 }}>
 <option value="" disabled>Add provider…</option>
 {['Supabase','Cloudinary','GitHub','Vercel','Hostinger','Gmail','Chrome','Domain','Other'].map(name=><option key={name}>{name}</option>)}
 </select>
 <small>{admin?'Saving replaces this project’s entry.':'Access ends when this project leaves Submitted.'} {data.value&&'Closes after two minutes or when hidden.'}</small>
 {data.value&&<button type="button" onClick={async e=>{
   try{await navigator.clipboard.writeText(e.currentTarget.form.elements.secret.value);tell('Copied to clipboard')}
   catch{fail('Copy unavailable. Select the text to copy it manually.')}
 }}>Copy credentials</button>}
 <button disabled={busy}>{data.exists?'Save changes':'Submit credentials'}</button></form>}
 {admin&&data.history?.length>0&&<details><summary>Access history</summary>
 {data.history.map((item,i)=><p key={i}>{item.action.split(' · ')[0]} · {new Date(item.at).toLocaleString('en-IN')}</p>)}</details>}
 </>}
 {message&&<p role="status">{message}</p>}{error&&<p role="alert">{error}</p>}
 <button type="button" onClick={()=>box.current.close()}>Close</button></dialog></>
}
export function VaultRequests({remote}){
 const [rows,set]=useState(null),[error,fail]=useState('')
 if(!remote?.vaultRequests)return null
 return <div className="pjActions"><button onClick={async()=>{try{set((await remote.vaultRequests()).requests)}catch(e){fail(e.message)}}}>Credential reset requests</button>
 {rows?.map(r=><span key={r.project}>{r.project} <VaultPanel remote={remote} id={r.project}/></span>)}{rows?.length===0&&'No pending resets'}{error}</div>
}
import OwnerActions from './OwnerActions'
export function SharePayment(props){
 return props.sale.ownerRequired?<OwnerActions key={props.sale.id} {...props}/>:<LegacyPayment {...props}/>
}
function LegacyPayment({remote,sale,number}){
 const [test,setTest]=useState(false),[link,set]=useState(''),[error,fail]=useState(''),[busy,wait]=useState(false)
 if(remote?.practice&&!sale.paidAt)return <small>Test project · Payments disabled</small>
 if(!remote?.link||sale.paidAt)return null
 if(sale.paymentHold)return <strong>Payment under review · Contact Admin</strong>
 if(sale.captured)return <strong>Payment received · Admin confirmation pending</strong>

 return <div className="pjActions">{link?<><a href={link} target="_blank" rel="noreferrer">{test?'Open test checkout':'Open payment page'}</a>
 {!test&&<a href={'https://wa.me/'+number+'?text='+encodeURIComponent('ApplePai Salon CRM · ₹60,000. View payment details and status: '+link)} target="_blank" rel="noreferrer">Send via WhatsApp</a>}
 <button onClick={async()=>{try{await navigator.clipboard.writeText(link);fail('Link copied')}catch{fail(link)}}}>Copy link</button></>:
 <button className="pjPrimary" disabled={busy} onClick={async()=>{wait(true);try{const r=await remote.link(sale.id);if(r.disabled)fail('Online payments are not enabled yet.');else {setTest(!!r.test);set((r.test?location.origin+'/pay':appUrl('/pay'))+'#'+r.link)}}catch(e){fail(e.message)}finally{wait(false)}}}>Payment link · ₹60,000</button>}
 {error&&<small role="status">{error}</small>}</div>
}
export function ProjectBoard({db,remote,role,extra,openTask,trigger=0,initialLead=null}){
 const admin=role==='Admin',dist=role==='Distributor',s=admin?db.s:db
 const people=admin?db.a.users.filter(u=>u.role==='Distributor'&&u.status==='Active'):s.partners.filter(u=>u.status==='Active')
 const all=useMemo(()=>pipeline(s),[s]).slice()
 if(admin)for(const e of db.a.enquiries.filter(x=>x.status==='New'&&!x.lead))all.unshift({stage:0,enquiry:true,lead:{...e,owner:e.name,name:e.salon,area:e.locality}})
 const options=admin?stages.map((x,i)=>i===2?'Meeting fixed':x):stages.slice(1)
 const offset=admin?0:1
 const [seller,chooseSeller]=useState(''),[tab,pick]=useState(null),[dialog,show]=useState(null),[busy,wait]=useState(false),[error,fail]=useState(''),[query,search]=useState('')
 const box=useRef(null)
 const [focus,follow]=useState(initialLead)
 const selected=all.find(x=>x.lead.id===focus)
 const current=selected?selected.stage-offset:tab??(all.length?Math.max(0,all.reduce((n,r)=>Math.min(n,r.stage-offset),options.length-1)):0)
 const rows=all.filter(x=>x.stage===current+offset&&[x.lead.name,x.lead.owner,x.lead.phone].join(' ').toLowerCase().includes(query.toLowerCase()))
 if(selected&&rows.includes(selected))rows.unshift(...rows.splice(rows.indexOf(selected),1))
 async function move(row,action,status){
   if(busy)return
   fail('');wait(true)
   try{
     await remote.project({id:row.lead.id,action,status})
     follow(row.lead.id)
   }catch(e){fail(e.message)}finally{wait(false)}
 }
 function open(action,row){chooseSeller('');fail('');show({action,row});box.current.showModal()}
 useEffect(()=>{if(trigger&&remote?.project)open('create')},[trigger])
 const mode=dialog?.action
 const assign=['assign','create','convert'].includes(mode)
 async function submit(e){
   e.preventDefault()
   if(busy)return
   fail('')
   const data=Object.fromEntries(new FormData(e.currentTarget))
   if(dist)data.team=people.find(x=>x.id===data.seller)?.team||s.teams[0]?.id
   wait(true)
   try{
    await remote.project({...data,action:mode,id:dialog.row?.lead.id})
    follow(assign?null:dialog.row.lead.id)
    pick((assign?1:mode==='meeting'?2:mode==='quote'?4:stages.indexOf(data.status==='Not interested'?'Not-interested':data.status))-offset)
    search('');box.current.close()
   }catch(e){fail(e.message)}finally{wait(false)}
 }
 return <section className="pjBoard" data-role={role}>
 <div className="pjActions pjTools"><label><Search aria-hidden="true" size={17}/><input type="search" autoComplete="off" name="findProject" aria-label="Find project" placeholder="Salon, owner or phone…" value={query} onChange={e=>search(e.target.value)}/></label>
 {(dist||admin)&&remote?.project&&<button className="pjPrimary" aria-label="Add new salon project" onClick={()=>open('create')}><Plus aria-hidden="true"/>New project</button>}</div>
 <Tabs value={current} onChange={i=>{follow(null);pick(i);fail('')}} options={options.map((x,i)=>x+' · '+all.filter(r=>r.stage===i+offset).length)}/>
 {error&&!dialog&&<p role="alert">{error}</p>}
 {!rows.length&&<div className="pjEmpty"><Store aria-hidden="true"/><strong>{query?'No matching salons':'No projects in this stage'}</strong><small>{query?'Try a different name or mobile number.':'Choose another stage to view projects.'}</small></div>}
 <div className="pjGrid">{rows.map(row=>{
 const {lead:l,sale,payment:r,task}=row
 const number=mobile(l.phone)?'91'+mobile(l.phone):''
 const rep=s.partners.find(u=>u.id===(sale?.partner||task?.partner||l.seller))
 const distributor=admin&&db.a.users.find(u=>u.id===s.teams.find(t=>t.id===l.team)?.distributor)
 const project=admin&&db.d.projects.find(x=>sale&&x.sale===sale.id)
 const partner=role==='Partner'
 const mine=!!remote?.project&&(partner?(!task||task.partner===remote.me.id):remote.me.id===l.seller&&!task)
 const started=task?task.status==='In progress':!!l.saleStarted
 const active=mine&&!sale&&!l.rejectedAt
 const step=l.rejectedAt?'Rejected':row.stage===1&&started?'Selling started':row.stage===5?'Not interested':sale?.status==='Pending'?'Awaiting approval':options[current]
 const progress=[0,started?2:1,3,4,5,5,6,7][row.stage]
 const pending=dist?r?.amount-r?.paid:r?.partnerAmount-r?.partnerPaid
 return <article key={l.id} className="pjCard"><div className="pjIdentity">
 <span className="pjMark"><Store aria-hidden="true" size={21}/></span>
 <div><h3>{l.name}</h3><small>{row.enquiry?'Website enquiry':l.area||l.source}</small></div>
 <span className="pjStage" data-stage={row.stage}>{step}</span></div>
 <div className="pjJourney" aria-label={step} role="progressbar" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={7}>{Array.from({length:7},(_,i)=><i key={i} data-done={i<progress}/>)}</div>
 <div className="pjLine pjOwner"><span><b>{l.owner}</b><small>{l.phone}</small></span>{number&&<div className="pjActions"><a aria-label={'Call '+l.owner} href={'tel:+'+number}><Phone/></a><a aria-label={'WhatsApp '+l.owner} href={'https://wa.me/'+number} target="_blank" rel="noreferrer"><MessageCircle/></a></div>}</div>
 {admin?<dl className="pjPeople">{[['Admin',remote?.me?.name||'ApplePai'],['Distributor',distributor?.name],['Partner',rep?.name],['Developer',project&&!project.selfDevelopment&&db.a.users.find(u=>u.id===project.developer)?.name]].filter(x=>x[1]).map(([label,name])=><div key={label}><dt>{label}</dt><dd>{name}</dd></div>)}</dl>:dist&&<p>{rep?'You and '+rep.name:'Self-assigned'}</p>}
 {row.meeting&&<p>Meeting · {row.meeting.date} {row.meeting.time}</p>}
 {sale?.status==='Pending'&&<p>Admin approval will unlock owner registration.</p>}
 {row.stage===6&&!sale?.ownerRequired&&!remote?.checkoutEnabled&&<small>Share payment details · Manual transfer only. Admin confirms payment.</small>}
 {row.stage===7&&<strong>Customer payment confirmed</strong>}
 {!admin&&<b className="pjAmount">{!r||r.lockReason?'Awaiting payment · '+money(dist&&!rep?10000:dist?3000:7000):pending>0?'Pending · '+money(pending):'Paid · '+money(dist?r.paid:r.partnerPaid)}</b>}
 <div className="pjActions">
 {remote?.project&&!sale&&!l.rejectedAt&&(admin||dist)&&!task&&!row.meeting&&!row.visit&&!started&&<button className={!mine?'pjPrimary':''} onClick={()=>open(row.enquiry?'convert':'assign',row)}>{row.enquiry?'Accept and assign':dist?'Assign to myself or partner':'Assign marketing'}</button>}
 {active&&row.stage===1&&!started&&<button disabled={busy} className="pjPrimary" onClick={()=>move(row,'start')}>Start sale</button>}
 {active&&row.stage===1&&started&&<button className="pjPrimary" onClick={()=>open('meeting',row)}>Schedule meeting</button>}
 {active&&row.meeting&&<>
 {task&&!started?<button className="pjPrimary" disabled={busy} onClick={()=>move(row,'start')}>Start sale</button>:
 <><button className="pjPrimary" onClick={()=>open('stage',row)}>Mark visited</button>
 <button onClick={()=>open('meeting',row)}>Reschedule</button></>}
 </>}
 {active&&!row.meeting&&[3,5].includes(row.stage)&&<button disabled={busy} className="pjPrimary" onClick={()=>move(row,'stage','Interested')}>Interested</button>}
 {active&&!row.meeting&&row.stage===4&&<button className="pjPrimary" onClick={()=>open('quote',row)}>Ready for payment</button>}
 {active&&!row.meeting&&[3,4].includes(row.stage)&&<button disabled={busy} onClick={()=>move(row,'stage','Not interested')}>Not interested</button>}
 {partner&&mine&&!l.rejectedAt&&!sale?.paidAt&&!sale?.captured&&(started||row.stage>1)&&<button onClick={()=>open('reject',row)}>Reject project</button>}
 {openTask&&<button onClick={()=>openTask(row)}>Open project <ChevronRight/></button>}</div>
 {sale?.status==='Approved'&&<SharePayment remote={remote} sale={sale} number={number}/>}
 {extra?.(row,project)}</article>})}</div>
 <dialog className="apDialog" ref={box} onClose={()=>show(null)} aria-label="Project details">
 {dialog&&<form className="pjForm" onSubmit={submit}><strong>{mode==='create'?'New salon project':dialog.row.lead.name}</strong>
 {mode==='create'&&<>{[['name','Salon'],['owner','Owner'],['phone','Mobile number'],['area','Location'],['branches','Branches']].map(([name,label])=><label key={name}>{label}<input name={name} required type={name==='branches'?'number':name==='phone'?'tel':'text'} defaultValue={name==='branches'?1:''} min="1" maxLength={120}/></label>)}</>}
 {assign&&<label>Marketing owner<select name="seller" required value={seller} onChange={e=>chooseSeller(e.target.value)}><option disabled value="">Choose an owner</option><option value="self">Myself</option>{people.map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</select></label>}
 {(mode==='meeting'||dist&&assign&&seller&&seller!=='self')&&<label>{assign?'Partner deadline':'Meeting date'}<input type="date" name="date" required defaultValue={dialog.row?.meeting?.date>=businessDate()?dialog.row.meeting.date:businessDate()} min={businessDate()}/></label>}
 {mode==='meeting'&&<label>Time<input type="time" name="time" defaultValue={dialog.row?.meeting?.time} required/></label>}
 {mode==='stage'&&<><input type="hidden" name="status" value="Visited"/><label>Visit notes<textarea name="notes" required/></label></>}
 {mode==='reject'&&<label>Reason for rejecting this project<textarea name="reason" maxLength={600} required/></label>}
 {mode==='quote'&&<><label>Agreed scope<textarea name="scope" defaultValue="Salon CRM · Admin, Manager, Staff and public website" required/></label><label><input type="checkbox" required/> Owner agreed to branch pricing (₹38,000 / ₹60,000 / ₹70,000) plus a required domain and selected add-ons</label></>}
 {error&&<p role="alert">{error}</p>}<button disabled={busy}>{busy?'Saving…':mode==='reject'?'Confirm rejection':mode==='quote'?'Request Admin approval':mode==='meeting'?'Save meeting':mode==='stage'?'Mark visited':'Save project'}</button><button type="button" disabled={busy} onClick={()=>box.current.close()}>Cancel</button></form>}
 </dialog></section>
}
