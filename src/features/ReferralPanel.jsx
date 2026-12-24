import {useEffect,useState} from 'react'
import {Gift,Copy,Share2} from 'lucide-react'
import {moneyIN} from './ownerPricing'
import './referrals.css'

export function Segments({options,selected,choose}){
 return <div className="rfTabs">{options.map((label,i)=><button key={label} type="button" aria-pressed={i===selected} onClick={()=>choose(i)}>{label}</button>)}</div>
}
function Panel({remote,owner,api}){
 const [data,set]=useState(null),[tab,select]=useState(/proof=1|tab=referrals/.test(location.search)?2:0),[note,tell]=useState(''),[busy,wait]=useState(false)
 const developer=remote?.me.role==='Developer'
 const call=(details)=>owner?api(details?'bank':'referrals',{details}):details?remote.owner('network','bank',{details}):remote.network()
 useEffect(()=>{
  let active=true,timer
  const load=()=>call().then(r=>{if(active&&r)set(r);else if(active)timer=setTimeout(load,1500)}).catch(e=>{if(active)tell(e.message)})
  load()
  const poll=owner?setInterval(()=>{if(!document.hidden)load()},30000):null
  return ()=>{active=false;clearInterval(poll);clearTimeout(timer)}
 },[remote?.revision,owner?.ownerId])
 async function save(e){
  e.preventDefault();wait(true)
  try{set(await call(Object.fromEntries(new FormData(e.currentTarget))));tell('Payout details saved')}
  catch(e){tell(e.message)}finally{wait(false)}
 }
 const url=owner&&data?location.origin+'/owner#'+data.code+'/'+encodeURIComponent(owner.profile?.salon||owner.salon):''
 const list=data?.rows.filter(x=>x.status===tab)||[]
 const transfers=data?.transfers||remote?.data.finance?.transfers||[]
 async function proof(p){
  try{const url=await remote.proof(p.mediaId);location.assign(url)}catch(e){tell(e.message)}
 }
 return <div className="rfPanel">
 {note&&<p role="status">{note}</p>}
 {!data&&!note&&<p>Loading…</p>}
 {data&&<>
 {owner&&<div className="rfHero"><Gift/><h2>Refer & Earn</h2>
 <p>Earn ₹4,000 for a single branch or ₹7,000 for multiple branches after full payment and verified handover.</p>
 <input aria-label="Referral registration link" readOnly value={url} onFocus={e=>e.target.select()}/>
 <div className="rfActions"><button onClick={async()=>{try{await navigator.clipboard.writeText(url);tell('Registration link copied')}catch{tell('Select and copy the link above.')}}}><Copy size={16}/> Copy link</button>
 <a href={'https://wa.me/?text='+encodeURIComponent((owner.profile?.salon||owner.salon)+' invites you to ApplePai Salon CRM. Register here '+url)} target="_blank" rel="noreferrer"><Share2 size={16}/> WhatsApp</a></div></div>}
 <details className="rfEntry"><summary>Payout details · {data.bank?'Edit':'Set up'}</summary>
 <form onSubmit={save}>
 {['name','upi','phone'].map((field,i)=><label key={field}>{['Bank account name','UPI ID','GPay / PhonePe mobile'][i]}<input name={field} required maxLength={i===2?10:90} defaultValue={data.bank?.[field]||''} pattern={i===2?'[6-9][0-9]{9}':undefined}/></label>)}
 <button disabled={busy}>Save payout details</button></form></details>
 {!developer&&<>
 {!owner&&<p>Earn ₹2,000 for a single branch or ₹3,000 for multiple branches when an owner you registered refers a new salon. Verified handover is required.</p>}
 <Segments options={['Registered · No purchase','Purchased · Pending','Paid projects']} selected={tab} choose={select}/>
 {!list.length&&<p>No referrals in this view.</p>}
 {list.map(x=><article className="rfEntry" key={x.id}><strong>{x.salon}</strong>
 <b className="orderPhase">{x.stage}</b>
 <details><summary>Project details</summary><p>{x.paidAt?'Purchased · '+String(x.paidAt).slice(0,10):'Awaiting purchase'}</p><p>Received · {moneyIN(x.received||0)}</p></details>
 {!owner&&<small>Referred by {x.sponsor}</small>}
 <span>{(x.test?'TEST · No transfer · ':'')+(tab===2?'Paid '+moneyIN(x.received):x.amount?moneyIN(x.amount-x.received)+(x.verified?' pending':' · Awaiting verified handover'):'Awaiting plan approval')}</span></article>)}
 </>}
 {!!transfers.length&&<details className="rfEntry" open={tab===2}><summary>Payment notifications · {transfers.length}</summary>
 {transfers.map((p,i)=><div className="rfEntry" key={i}><b>{moneyIN(Number(p.amount))} · {p.date}</b>{p.message&&<span>{p.message}</span>}<small>Transaction ID · {p.reference}</small>
 {p.proof?<a href={p.proof} target="_blank" rel="noreferrer">Payment screenshot</a>:p.mediaId&&<button onClick={()=>proof(p)}>Payment screenshot</button>}</div>)}</details>}
 </>}
 </div>
}
export default function ReferralPanel(props){
 const [open,toggle]=useState(location.search.includes('proof=1'))
 if(props.owner)return <section className="owPanel"><Panel {...props}/></section>
 if(!props.remote?.owner||props.remote.readOnly||props.remote.practice)return null
 return <details className="apHandover" open={open} onToggle={e=>toggle(e.currentTarget.open)}><summary><Gift size={17}/>{props.remote.me.role==='Developer'?'Payout details':'Owner partners'} · Payments</summary>{open&&<Panel {...props}/>}</details>
}
