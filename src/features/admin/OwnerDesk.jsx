import {useEffect,useState} from 'react'
import {useSearchParams} from 'react-router-dom'
import {useAdmin} from './ui'
import {by,ledger} from './model'
import {DesignPicker,DesignLink} from '../DesignPicker'
import {designFor} from '../siteDesigns'
import {Brief,Contact} from '../OwnerBrief'
import OwnerActions from '../OwnerActions'
import {moneyIN,quote} from '../ownerPricing'

export function useOwners(remote){
 const [data,set]=useState({owners:[]}),[key,bump]=useState(0)
 const active=!!remote?.directory&&!remote.practice&&!remote.readOnly
 useEffect(()=>{
  if(!active)return
  let cancelled=false,timer
  async function read(){
   const r=await remote.directory()
   if(cancelled)return
   if(r?.owners)set(r)
   else timer=setTimeout(read,15000)
  }
  read()
  return ()=>{cancelled=true;clearTimeout(timer)}
 },[active,remote?.revision,remote?.me?.id,key])
 return active?{...data,reload:()=>bump(k=>k+1)}:{owners:[]}
}
function Tabs({items,value,select,counts={}}){
 return <div className="odTabs">{items.map(t=><button key={t} aria-pressed={value===t} onClick={e=>{select(t);e.currentTarget.scrollIntoView({inline:'center',block:'nearest'})}}>{t}{counts[t]!=null&&<b> · {counts[t]}</b>}</button>)}</div>
}
function Rates({rates}){
 const {remote,directory,tell}=useAdmin()
 const [saving,wait]=useState(false)
 async function save(e){
  e.preventDefault()
  const [a,b,c,large]=Array.from(new FormData(e.target).values(),Number)
  wait(true)
  try{await remote.owner('directory','pricing',{rates:{domain:[a,b,c],large},previous:rates});directory.reload();tell('Purchase prices saved')}
  catch(err){tell(err.message)}finally{wait(false)}
 }
 return <form className="odCard" onSubmit={save}><strong>CRM · ₹38,000 single · ₹60,000 for 2–5 · ₹70,000 for 6–10</strong><p>One domain is required. Up to five branches include database hosting. Existing approved plans keep their prices.</p>
 {['Domain · 1 year','Domain · 2 years','Domain · 3 years','Supabase · 6–10 branches per year'].map((t,i)=><label key={t}>{t} (₹)<input name={'fee'+i} defaultValue={i===3?rates.large:rates.domain[i]} type="number" min="0" max="1000000" required/></label>)}
 <button disabled={saving} className="odMain">Save prices</button></form>
}
function PlanReview({sale,plan,outdated}){
 const {remote,directory,tell}=useAdmin()
 const [busy,set]=useState(false)
 async function decide(action){
  if(busy||action==='reject'&&!confirm('Reject this purchase request and ask the owner to resubmit?'))return
  set(true)
  try{
   await remote.owner(sale.id,action,{plan,requestKey:sale.requestKey})
   await remote.refresh()
   directory.reload()
   tell(action==='approve'?'Purchase plan confirmed':'Purchase plan rejected')
  }catch(e){tell(e.message)}finally{set(false)}
 }
 return <div className="odRow"><button className="odMain" disabled={busy||outdated} onClick={()=>decide('approve')}>Confirm plan</button>
 <button disabled={busy} onClick={()=>decide('reject')}>Reject plan</button></div>
}
function Record({o,access=false}){
 const {remote,db,directory,go,tell}=useAdmin()
 const [preview,set]=useState(null)
 const sale=by(db.s.deals,o.sale)
 if(!sale)return null
 const lead=by(db.s.leads,sale.lead),plan=o.plan
 const outdated=plan&&!o.approved_at&&(!plan.total||quote(plan,directory.rates)?.total!==plan.total)
 async function open(){
  try{set(preview?null:await remote.owner(o.sale,'preview'))}catch(e){tell(e.message)}
 }
 return <article className="odCard">
 <strong>{lead?.name} · {lead?.owner}</strong>
 <small>{o.email||'Registration pending'} {o.registered_at&&' · '+new Date(o.registered_at).toLocaleDateString('en-IN')}</small>
 <Contact phone={o.profile?.phone||lead?.phone}/>
 {o.owner_id&&<small>Owner ID · {o.owner_id}</small>}
 {o.profile&&<p>{o.profile.owner} · {o.profile.salon} · {o.profile.address}</p>}
 {o.ui_request&&<b>{o.ui_request.test?'Test · ':''}Upgrade requested · {o.ui_request.name} · {o.ui_request.code} · {moneyIN(o.ui_request.fee)}</b>}
 {o.reports?.map(t=><p key={t.id}>{t.status} · {t.title} · {t.description}</p>)}
 {plan&&<div>{plan.branches} · {plan.years} yr domain · {moneyIN(plan.total??sale.approvedTotal)} · {sale.testPayment?'Test purchase · No funds transferred':sale.paidAt?'Paid':o.test_at?'Test purchase · No funds transferred':o.approved_at?'Approved':'Awaiting review'}</div>}
 {plan&&designFor(plan.designCode)&&<div><b>{designFor(plan.designCode).name} · {designFor(plan.designCode).code} · {moneyIN(plan.designFee??0)}</b><DesignLink design={designFor(plan.designCode)}/></div>}
 {plan&&!o.approved_at&&!access&&<PlanReview sale={sale} plan={plan} outdated={outdated}/>}
 {outdated&&<strong>Ask the owner to resubmit at current prices before approving.</strong>}
 {o.confirmed_at&&!o.verified_at&&<b>Owner confirmed · Call to verify setup</b>}
 {o.needs_quote&&<b>Review support request</b>}
 <div className="odRow"><button onClick={()=>go(o.test_at&&!sale.paidAt?'projects?group=Development&stage=Test+purchases':'projects?deal='+encodeURIComponent(o.sale))}>Project details</button>
 {access?<button onClick={open}>{preview?'Close':'Access account · Read only'}</button>:o.registered_at&&<Brief remote={remote} sale={o.sale} admin/>}</div>
 {preview&&<><strong>Owner workspace · Read only</strong>
 <p>{preview.requirements.services}</p><p>{preview.requirements.website}</p>
 {preview.images.map((url,i)=><a key={i} target="_blank" rel="noreferrer" href={url}>Salon photo {i+1}</a>)}
 {preview.visit&&<p>Visit · {preview.visit.name} · {new Date(preview.visit.time).toLocaleString()}</p>}
 {preview.tickets.map(t=><p key={t.id}>{t.title} · {t.description}</p>)}
 {preview.notifications.map(n=><small key={n.id}>{n.text}</small>)}</>}
 {!access&&<OwnerActions remote={remote} sale={sale} number={'91'+String(lead?.phone||'').slice(-10)}/>}
 </article>
}
const options=['New owners','Old owners','Purchases','CRM purchase plans','Access account','Details']
export function SalonOwners(){
 const [tab,select]=useState(options[0])
 const {directory,db,match}=useAdmin()
 const rows=directory.owners.filter(o=>{
  if(!o.registered_at)return false
  const sale=by(db.s.deals,o.sale),lead=by(db.s.leads,sale?.lead)
  if(!match({ownerId:o.owner_id,profile:o.profile?.salon,upgrade:o.ui_request?.code,id:o.sale,design:o.plan&&designFor(o.plan.designCode)?.code,style:o.plan&&designFor(o.plan.designCode)?.name,email:o.email,name:lead?.name,phone:lead?.phone,owner:lead?.owner}))return false
  const recent=Date.now()-Date.parse(o.registered_at)<30*86400000
  return tab===options[0]?recent:tab===options[1]?!recent:tab===options[2]?!!sale?.paidAt||!!o.test_at:true
 })
 return <div className="odStack"><Tabs items={options} value={tab} select={select}/>
 {!directory.rates?<p>{directory.reload?'Loading owner accounts…':'Available in the live Admin workspace'}</p>:tab===options[3]?<><Rates key={JSON.stringify(directory.rates)} rates={directory.rates}/>
 <DesignPicker locked owners={directory.owners.map(o=>{
 const sale=by(db.s.deals,o.sale)
 return {...o,paid:sale?.paidAt&&!sale.paymentHold,salon:by(db.s.leads,sale?.lead)?.name}
 })}/></>:<>
 {options.indexOf(tab)<2&&<small>{tab===options[0]?'Registered in the last 30 days':'Registered over 30 days ago'}</small>}
 {rows.map(o=><Record key={o.sale} o={o} access={tab===options[4]}/>)}
 {!rows.length&&<p>No matching owners</p>}</>}</div>
}
const tabs=['Registration link','Purchase plan','Project Handover','Project Developed','Bugs fixes','Pending payments','Other approvals']
export function ApprovalTabs({children}){
 const {db,directory,go,remote}=useAdmin()
 const alerts=db.s.alerts.filter(a=>a.sale&&a.recipient===(remote?.me.id||'admin')).sort((a,b)=>String(b.at).localeCompare(String(a.at))),[params,change]=useSearchParams()
 const tab=params.has('queue')?tabs[6]:params.get('review')||tabs[0]
 const index=tabs.indexOf(tab)
 const rows=directory.owners.filter(o=>[
 !o.registered_at,o.plan&&!o.approved_at,o.registered_at&&!o.verified_at&&db.d.projects.some(p=>p.sale===o.sale&&p.handover),false,o.needs_quote
 ][index])
 const projects=db.d.projects.filter(p=>index===3?p.status==='Submitted':index===4&&p.bugs?.some(b=>(b.ownerTicket||b.fixedAt)&&!b.closedAt))
 const deals=index===0?db.s.deals.filter(s=>s.status==='Pending'):[]
 const due=index===5?ledger(db).filter(l=>l.amount>l.received):[]
 return <div className="odStack"> {alerts.length>0&&<details className="odCard"><summary>{alerts[0].text}</summary>{alerts.map(a=><p key={a.id}>{a.date} · {a.text}</p>)}<button onClick={()=>go('sells')}>Open Sales</button></details>}
 <Tabs counts={{[tabs[1]]:directory.owners.filter(o=>o.plan&&!o.approved_at).length}} items={tabs} value={tab} select={review=>change({review})}/>
 {index===6?children:<>
 {index!==1&&directory.owners.some(o=>o.plan&&!o.approved_at)&&<button onClick={()=>change({review:tabs[1]})}>Purchase requests awaiting approval · {directory.owners.filter(o=>o.plan&&!o.approved_at).length}</button>}
 {index!==2&&directory.owners.some(o=>o.confirmed_at&&!o.verified_at)&&<button onClick={()=>change({review:tabs[2]})}>Owner confirmed handover · Verify by phone</button>}
 {index!==4&&db.d.projects.some(p=>p.bugs?.some(b=>b.ownerTicket&&!b.closedAt))&&<button onClick={()=>change({review:tabs[4]})}>Owner support · Review open reports</button>}
 {deals.map(s=><article className="odCard" key={s.id}><strong>{by(db.s.leads,s.lead)?.name}</strong><button onClick={()=>go('projects?deal='+encodeURIComponent(s.id))}>Review sale for registration</button></article>)}
 {rows.map(o=><Record key={o.sale} o={o}/>)}
 {projects.map(p=><article key={p.id} className="odCard"><strong>{p.name}</strong>
 {index===4&&p.bugs.filter(b=>(b.ownerTicket||b.fixedAt)&&!b.closedAt).map(b=><span key={b.id}>{b.title} · {b.fixedAt?'Awaiting approval':'Reported by owner'}</span>)}
 <button onClick={()=>go('projects/'+encodeURIComponent(p.id)+'?panel='+(index===3?'Development':'Bugs'))}>Review {index===3?'submission':'fix'}</button></article>)}
 {index===5&&<div className="odRow"><button onClick={()=>go('invoices')}>Customer payments</button><button onClick={()=>go('commissions')}>Review payouts</button></div>}
 {due.map(l=><article className="odCard" key={l.id}><strong>{l.name} · {moneyIN(l.amount-l.received)}</strong>{l.available>0?<button onClick={()=>go('commissions')}>Review payout</button>:<small>{l.lockReason||'Awaiting clearance or payout confirmation'}</small>}</article>)}
 {!rows.length&&!projects.length&&!due.length&&!deals.length&&<p>No items awaiting review</p>}</>}
 </div>
}
