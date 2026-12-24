import {Phone,MessageCircle} from 'lucide-react'
import {useProgress} from './SaleProgress'
import {Contact} from './OwnerBrief'
import {businessDate,plusWorkdays} from './projectRules'
import {useRef,useState} from 'react'
import {designFor} from './siteDesigns'
import {moneyIN} from './ownerPricing'
import {appUrl} from '../pwa'

export default function OwnerActions({remote,sale,number}){
 const progress=useProgress().byId.get(sale.id)
 const dialog=useRef()
 const [info,set]=useState(null),[link,share]=useState(''),[busy,wait]=useState(false),[note,tell]=useState('')
 if(!remote?.owner||remote.readOnly||remote.practice)return null
 const mine=remote.me.id===sale.partner,admin=remote.me.role==='Admin'
 const state=sale.paymentHold?'Payment under review':sale.paidAt?(sale.handoverVerified?'Handover verified':sale.outForSetupAt?'Out for setup':sale.setupScheduledAt?'Ready for setup · Visit scheduled':sale.setupReadyAt?'Ready for setup':sale.testPayment?'Test purchase confirmed':'Payment confirmed'):sale.planConfirmed?'Plan approved':sale.planState==='Requested'?'Purchase request sent':sale.planState==='Rejected'?'Plan rejected':null
 const registered=progress?.registered||info?.registered||sale.planState||sale.planConfirmed
 const phone=String(progress?.phone||number||'').replace(/\D/g,'').slice(-10)
 const follow=registered&&!sale.paidAt&&!sale.captured&&!sale.paymentHold&&!sale.planState&&!sale.planConfirmed
 const prompt=follow&&<div className="saleFollow"><strong>Convince to purchase</strong>{phone.length===10&&<>
 <a aria-label="WhatsApp owner" target="_blank" rel="noreferrer" href={'https://wa.me/91'+phone+'?text='+encodeURIComponent('Welcome to ApplePai! Can I help you choose a CRM plan for your salon?')}><MessageCircle size={17}/></a>
 <a aria-label="Call owner" href={'tel:+91'+phone}><Phone size={17}/></a></>}</div>
 if(!mine&&!admin)return prompt||<small>{state||'Registration managed by the assigned seller'}</small>
 const due=sale.paidAt&&plusWorkdays(businessDate(new Date(sale.paidAt)))
 const min=new Date(Date.now()+19800000+60000).toISOString().slice(0,16)
 const pending=mine&&sale.setupReadyAt&&!sale.outForSetupAt&&!sale.paymentHold
 async function act(action,values){
  if(busy)return
  wait(true);tell('')
  try{
   const run=(a,v)=>remote.owner(sale.id,a,v)
   const r=await run(action,values)
   if(r.link)share(appUrl('/owner')+'#'+r.link)
   else if(r.saved){dialog.current?.close();set(null);tell('Saved');await remote.refresh()}
   else {set(r);if(r.registered)share('')}
  }catch(e){tell(e.message)}finally{wait(false)}
 }
 return <div className="pjActions" style={{width:'100%',overflowWrap:'anywhere'}}>
 {prompt}
 {state&&<strong style={{width:'100%'}}>{state}</strong>}
 {pending&&(sale.setupScheduledAt?<button className="pjPrimary" disabled={busy} onClick={()=>{if(confirm('Are you leaving for the salon now?'))act('dispatch')}}>Out for setup</button>:<>
 <button className="pjPrimary" disabled={busy} onClick={()=>{dialog.current.showModal();act('info')}}>Start setup</button>
 <dialog className="odDialog" ref={dialog} aria-label="Schedule setup">
 <form className="odCard" onSubmit={e=>{e.preventDefault();const v=Object.fromEntries(new FormData(e.target));act('schedule',{...v,time:v.time+':00+05:30'})}}>
 <div className="odRow"><strong>Schedule setup</strong><button type="button" onClick={()=>dialog.current.close()}>Close</button></div>
 <span>Agree on a visit with the owner by {due} (IST).</span>
 <Contact phone={info?.phone||number} text="When can we visit your salon to set up ApplePai?"/>
 <label>Setup executive<input required maxLength={100} name="name" defaultValue={remote.me.name}/></label>
 <label>Executive mobile<input required name="phone" pattern="[6-9][0-9]{9}" defaultValue={String(remote.me.phone||'').slice(-10)}/></label>
 <label>Visit time · IST<input required name="time" min={min} max={due+'T23:59'} type="datetime-local"/></label>
 {min.slice(0,10)>due?<strong>Delivery deadline passed. Contact Admin.</strong>:<button className="odMain" disabled={busy||!info}>Schedule setup</button>}
 <span role="status">{note}</span></form></dialog></>)}

 <button disabled={busy} onClick={()=>act('info')}>{info?'Refresh owner details':'Owner details & handover'}</button>
 {mine&&!sale.paidAt&&!sale.planConfirmed&&!sale.planState&&!registered&&!link&&<button disabled={busy} className="pjPrimary" onClick={()=>act('invite')}>Registration link</button>}
 {!registered&&link&&<><a target="_blank" rel="noreferrer" href={'https://wa.me/'+number+'?text='+encodeURIComponent('Register your ApplePai salon owner account within 7 days. Keep this one-time link private. '+link)}>Send via WhatsApp</a>
 <button onClick={async()=>{try{await navigator.clipboard.writeText(link);tell('Registration link copied')}catch{tell(link)}}}>Copy registration link</button></>}
 {info&&<div style={{width:'100%',display:'grid',gap:12,padding:12,borderRadius:16,background:'rgba(112,91,241,.08)'}}>
 <strong>{info.verified?'Handover verified':info.confirmed?'Owner confirmed · Call pending':info.setup?'Awaiting owner confirmation':sale.outForSetupAt?'Out for setup':sale.setupReadyAt?'Ready for setup':info.approved?'Plan confirmed':info.registered?'Owner registered':'Awaiting registration'}</strong>
 {admin&&info.registered&&<>
 <span>{info.email}</span>
 {info.plan&&<><b>{info.plan.branches} · {info.plan.years} year domain · {designFor(info.plan.designCode)?.name} ({info.plan.designCode||"AP0001"}) · {moneyIN(info.plan.designFee||0)}</b>
 {!sale.planState&&!info.approved&&!!info.plan.total&&<button disabled={busy} onClick={()=>act('approve',{plan:info.plan,requestKey:info.requestKey})}>Confirm plan · {moneyIN(info.plan.total)}</button>}</>}
 {Object.entries(info.requirements).map(([key,text])=>text&&<div key={key}><b>{key}</b><p style={{whiteSpace:'pre-wrap'}}>{text}</p></div>)}
 {info.images.map((url,i)=><a href={url} key={i} target="_blank" rel="noreferrer">Salon photo {i+1}</a>)}
 {info.tickets.map(t=><section key={t.id}><strong>{t.title} · {t.paid?'Paid quote':'Free support'}</strong><p>{t.description}</p>
 {t.bug?'Sent to development':<button disabled={busy} onClick={()=>{if(!t.paid||confirm('Has the owner approved your paid support quote?'))act('forward',{ticket:t.id,agreed:true})}}>Assign bug to developer</button>}</section>)}
 {info.confirmed&&!info.verified&&<button disabled={busy} onClick={()=>{if(confirm('Have you called the salon owner and verified successful handover? This unlocks eligible payments.'))act('verify',{called:true})}}>Verify owner call</button>}
 </>}
 {info.visit&&<span>{info.visit.name} · {info.visit.phone} · {new Date(info.visit.time).toLocaleString('en-IN',{timeZone:'Asia/Kolkata'})} IST</span>}
 {mine&&!sale.outForSetupAt&&info.delivered&&info.visit&&info.visit.phase!=="scheduled"&&!info.setup&&<button disabled={busy} onClick={()=>{if(confirm('Were all four apps set up at the salon?'))act('setup')}}>Mark setup complete</button>}
 </div>}
 {note&&<small role="status">{note}</small>}
 </div>
}
