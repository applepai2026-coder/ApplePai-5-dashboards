import {useState} from 'react'
import {designFor} from './siteDesigns'
import {moneyIN} from './ownerPricing'
import {appUrl} from '../pwa'

export default function OwnerActions({remote,sale,number}){
 const [info,set]=useState(null),[link,share]=useState(''),[busy,wait]=useState(false),[note,tell]=useState('')
 if(!remote?.owner||remote.readOnly||remote.practice)return null
 const mine=remote.me.id===sale.partner,admin=remote.me.role==='Admin'
 if(!mine&&!admin)return <small>Registration managed by the assigned seller</small>
 async function act(action,values){
  if(busy)return
  wait(true);tell('')
  try{
   const run=(a,v)=>remote.owner(sale.id,a,v)
   const r=await run(action,values)
   if(r.link)share(appUrl('/owner')+'#'+r.link)
   else if(r.saved){set(null);tell('Saved · Refresh owner details to review.');await remote.refresh()}
   else {set(r);if(r.registered)share('')}
  }catch(e){tell(e.message)}finally{wait(false)}
 }
 return <div className="pjActions" style={{width:'100%',overflowWrap:'anywhere'}}>
 <button disabled={busy} onClick={()=>act('info')}>{info?'Refresh owner details':'Owner details & handover'}</button>
 {mine&&!sale.paidAt&&!sale.planConfirmed&&!info?.registered&&!link&&<button disabled={busy} className="pjPrimary" onClick={()=>act('invite')}>Registration link</button>}
 {link&&<><a target="_blank" rel="noreferrer" href={'https://wa.me/'+number+'?text='+encodeURIComponent('Register your ApplePai salon owner account within 7 days. Keep this one-time link private. '+link)}>Send via WhatsApp</a>
 <button onClick={async()=>{try{await navigator.clipboard.writeText(link);tell('Registration link copied')}catch{tell(link)}}}>Copy registration link</button></>}
 {info&&<div style={{width:'100%',display:'grid',gap:12,padding:12,borderRadius:16,background:'rgba(112,91,241,.08)'}}>
 <strong>{info.verified?'Handover verified':info.confirmed?'Owner confirmed · Call pending':info.setup?'Awaiting owner confirmation':info.delivered?'Ready for setup':info.approved?'Plan confirmed':info.registered?'Owner registered':'Awaiting registration'}</strong>
 {admin&&info.registered&&<>
 <span>{info.email}</span>
 {info.plan&&<><b>{info.plan.branches} · {info.plan.years} year domain · {designFor(info.plan.designCode)?.name} ({info.plan.designCode||"AP0001"}) · {moneyIN(info.plan.designFee||0)}</b>
 {!info.approved&&!!info.plan.total&&<button disabled={busy} onClick={()=>act('approve',{plan:info.plan})}>Confirm plan · {moneyIN(info.plan.total)}</button>}</>}
 {Object.entries(info.requirements).map(([key,text])=>text&&<div key={key}><b>{key}</b><p style={{whiteSpace:'pre-wrap'}}>{text}</p></div>)}
 {info.images.map((url,i)=><a href={url} key={i} target="_blank" rel="noreferrer">Salon photo {i+1}</a>)}
 {info.tickets.map(t=><section key={t.id}><strong>{t.title} · {t.paid?'Paid quote':'Free support'}</strong><p>{t.description}</p>
 {t.bug?'Sent to development':<button disabled={busy} onClick={()=>{if(!t.paid||confirm('Has the owner approved your paid support quote?'))act('forward',{ticket:t.id,agreed:true})}}>Assign bug to developer</button>}</section>)}
 {info.confirmed&&!info.verified&&<button disabled={busy} onClick={()=>{if(confirm('Have you called the salon owner and verified successful handover? This unlocks eligible payments.'))act('verify',{called:true})}}>Verify owner call</button>}
 </>}
 {info.visit&&<span>{info.visit.name} · {info.visit.phone} · {new Date(info.visit.time).toLocaleString('en-IN',{timeZone:'Asia/Kolkata'})} IST</span>}
 {admin&&info.delivered&&!info.setup&&<form style={{display:'grid',gap:8}} onSubmit={e=>{e.preventDefault();const v=Object.fromEntries(new FormData(e.target));act('schedule',{...v,time:v.time+':00+05:30'})}}>
 <b>Setup visit · IST</b><input required name="name" aria-label="Setup executive" placeholder="Setup executive"/><input required name="phone" pattern="[6-9][0-9]{9}" aria-label="Executive mobile" placeholder="Executive mobile"/><input required name="time" aria-label="Visit time" type="datetime-local"/><button disabled={busy}>{info.visit?'Reschedule':'Schedule visit'}</button></form>}
 {mine&&info.delivered&&!info.visit&&!info.setup&&<small>Awaiting visit schedule from Admin</small>}
 {mine&&info.delivered&&info.visit&&!info.setup&&<button disabled={busy} onClick={()=>{if(confirm('Were all four apps set up at the salon?'))act('setup')}}>Mark setup complete</button>}
 </div>}
 {note&&<small role="status">{note}</small>}
 </div>
}
