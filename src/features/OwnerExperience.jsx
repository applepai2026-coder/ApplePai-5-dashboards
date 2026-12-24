import {useState,useEffect,useRef} from 'react'
import {Bell,ChevronRight,Pause,Play,ChevronLeft,Phone,Check} from 'lucide-react'
import {DesignPicker} from './DesignPicker'
import {defaultCode} from './siteDesigns'
import {ranges} from './ownerRules'
import {basePrice,quote,moneyIN,deliveryStep,steps} from './ownerPricing'
export function Tracking({d}){
 const current=d.testComplete?[0,1,2,3,4,5,5][d.testStage]:deliveryStep(d)
 return <><h2>Delivery tracking</h2>{d.paid&&d.test&&<strong>Test order · No funds transferred</strong>}{d.testComplete&&<div className="owNote">Test delivery · No real order or shipment. {d.testStage===6?'Verified by Admin':d.testStage===4?'Setup simulated. Confirm below.':''}</div>}
 <p>Target · {d.target||'Three working days from full payment'}</p>
 {d.review?<strong>Payment under review</strong>:<ol className="owSteps">{steps.map((s,i)=><li key={s} data-on={i<=current} aria-current={i===current?'step':undefined}><span>{i<current?<Check size={16}/>:i+1}</span>{d.testComplete&&i===0?'Test payment received':s}</li>)}</ol>}
 {d.visit&&<div className="owNote">Setup visit · {new Date(d.visit.time).toLocaleString('en-IN',{timeZone:'Asia/Kolkata',dateStyle:'medium',timeStyle:'short'})} IST<a href={'tel:+91'+d.visit.phone}><Phone size={16}/>{d.visit.name} · {d.visit.phone}</a></div>}</>
}
export function Purchase({d,save,busy}){
 const delivered=d.testComplete?d.testStage>=5:!!d.verified
 const [upgrade,showUpgrade]=useState(false)
 const [branches,setBranch]=useState(ranges.slice(0,3).includes(d.plan?.branches)?d.plan.branches:ranges[0])
 const [years,setYear]=useState(d.plan?.years||0)
 const [choice,choose]=useState(d.plan?.designCode??defaultCode)
 const designCode=d.approved?(d.plan?.designCode??defaultCode):choice
 const plan=d.approved?d.plan:quote({branches,years,designCode},d.rates)
 const db=plan?.database??(branches===ranges[2]?d.rates.large:0)
 const unchanged=plan&&d.plan&&designCode===(d.plan.designCode??defaultCode)&&plan.total===d.plan.total&&plan.years===d.plan.years&&plan.branches===d.plan.branches
 return <>
 {(d.testComplete||d.paid)&&<div className="owSwitch">{['Your purchase plan','Upgrade UI'].map((label,i)=><button key={label} aria-pressed={upgrade===!!i} onClick={()=>showUpgrade(!!i)}>{label}</button>)}</div>}
 {upgrade&&(d.testComplete||d.paid)?<>
 <p>{d.testComplete?'Test request · ':''}Choose a new website design for Admin review. No automatic charge or change to your original purchase.</p>
 {d.upgrade&&<strong role="status">Requested · {d.upgrade.name} · {d.upgrade.code}</strong>}
 {!delivered&&<p className="owNote">Explore designs now. Upgrades unlock when handover is complete.</p>}
 <DesignPicker value={designCode} upgrade blocked={!delivered||busy} requested={d.upgrade?.code} onSelect={code=>{if(!busy&&confirm('Request '+code+' for Admin review?'))save('upgrade',{code})}}/>
 </>:<>
 {d.test&&<div className="owNote" role="status"><strong>Razorpay · Test mode</strong><span>{d.testReview?'Test payment under review.':d.testComplete?'Test payment successful. Your real invoice remains unpaid.':'No money moves. Use only Razorpay test details.'}</span></div>}
 {d.planState==="Rejected"&&<p role="status">Plan rejected by Admin. Review your choices and submit a new request.</p>}
 <div className="owCost"><strong>Salon CRM</strong><b>{moneyIN(d.approved?plan.base??60000:basePrice(branches))}</b></div>
 <small>Admin, Manager, Staff and Public website web apps</small>
 {d.approved?<strong>{d.plan.branches} · {d.plan.years} year domain · Approved</strong>:<>
 <label>Salon branches<select value={branches} onChange={e=>setBranch(e.target.value)}>{ranges.slice(0,3).map(x=><option key={x}>{x}</option>)}</select></label>
 <strong>Choose a domain term</strong>
 <div className="owTerms">{d.rates.domain.map((price,i)=><button key={i} aria-pressed={years===i+1} onClick={()=>setYear(i+1)}>{i+1} year{i?'s':''}<b>{moneyIN(price)}</b></button>)}</div></>}
 {(!d.approved||plan?.total)&&<>
 <div className="owCost">Domain<b>{plan?moneyIN(plan.domain):'Select term'}</b></div>
 <div className="owCost">Supabase · first year<b>{db?moneyIN(db)+'/year':'Free'}</b></div>
 <div className="owCost">Cloudinary · 25 GB<b>Free</b></div><small>Monthly charges apply above 25 GB.</small>
 <div className="owCost">Hosting<b>Free</b></div></>}
 <DesignPicker value={designCode} onSelect={choose} locked={!!d.approved}/>
 <div className="owCheckout"><div className="owCost"><strong>Subtotal</strong><h2>{d.approved?moneyIN(d.amount):plan?moneyIN(plan.total):'—'}</h2></div>
 {!d.approved&&<button className="owPrimary" disabled={busy||!plan||!!unchanged} onClick={()=>save('plan',plan)}>{unchanged?'Awaiting Admin approval':d.plan?'Update purchase request':'Send purchase request'}</button>}
 {d.review&&<p role="alert">Payment under review. Please contact ApplePai before paying again.</p>}
 {d.captured&&!d.paid&&!d.review&&<p role="status">Payment received. Your invoice will be available after Admin confirmation.</p>}
 {d.approved&&!d.paid&&!d.review&&!d.captured&&<>
 <button className="owPrimary" disabled={busy||!d.online} onClick={()=>save('checkout')}>{d.testReview?'Review test payment':d.testComplete?'View test receipt':(d.test?'Test payment':'Pay')+' · '+moneyIN(d.amount)+(d.online?' with Razorpay':'')}</button>
 {!d.online&&<p>Online payments are disabled. Contact ApplePai for verified bank transfer instructions.</p>}</>}
 </div></>}
 </>
}
export function OwnerHero({d,notice,select}){
 const [index,set]=useState(0),[pause,stop]=useState(()=>matchMedia('(prefers-reduced-motion: reduce)').matches)
 const start=useRef(null)
 useEffect(()=>{if(pause)return;const t=setInterval(()=>{if(!document.hidden)set(n=>(n+1)%4)},5000);return()=>clearInterval(t)},[pause,index])
 const open=target=>{select('Home');requestAnimationFrame(()=>document.querySelector(target)?.scrollIntoView({block:'start'}))}
 const recent=d?.notifications?.[0]
 return <div className="owHero" onTouchStart={e=>start.current=e.touches[0].clientX} onTouchCancel={()=>start.current=null} onTouchEnd={e=>{if(start.current==null)return;const dx=start.current-e.changedTouches[0].clientX;if(Math.abs(dx)>55)set((index+(dx>0?1:3))%4)}} onFocusCapture={e=>{if(e.target.matches(':focus-visible'))stop(true)}}>
 <small>Salon owner · {d?.salon||'ApplePai'}</small>
 <div className="owSlide" key={index}>{[
 <><h1>{notice||'Your workspace'}</h1>{recent&&<button onClick={()=>select(recent.page)}>{recent.text.slice(0,90)} <ChevronRight size={17}/></button>}</>,
 <><h1>Four apps, one salon</h1><span>Manage appointments, staff and billing. Let clients book through your public website.</span></>,
 <><h1>Salon CRM from ₹38,000</h1><button onClick={()=>select('Purchase')}>Choose your design and add-ons <ChevronRight size={16}/></button></>,
 <><h1>Explore ApplePai</h1><div className="owTools"><button onClick={()=>open('#owner-demo')}>Start preview</button><button onClick={()=>open('#owner-guide')}>Watch CRM guide</button></div></>
 ][index]}</div>
 <div className="owTools"><button aria-label="Previous slide" onClick={()=>set((index+3)%4)}><ChevronLeft size={16}/></button>
 <small>{index+1} / 4</small><button aria-label="Next slide" onClick={()=>set((index+1)%4)}><ChevronRight size={16}/></button>
 <button aria-label={pause?'Play slides':'Pause slides'} onClick={()=>stop(!pause)}>{pause?<Play size={16}/>:<Pause size={16}/>}</button></div></div>
}
export function Inbox({d,select,save}){
 const dialog=useRef(),notes=d?.notifications||[],unread=notes.filter(x=>!d.readAt||Date.parse(x.at)>Date.parse(d.readAt)).length
 return <><button className="owBell" aria-label={'Notifications, '+unread+' unread'} onClick={()=>{dialog.current.showModal();if(unread)save('read',{latest:notes[0].id})}}><Bell size={19}/>{unread>0&&<b>{unread}</b>}</button>
 <dialog ref={dialog} className="owDialog" aria-label="Notifications"><div className="owPanel"><div className="owCost"><h2>Notifications</h2><button onClick={()=>dialog.current.close()}>Close</button></div>
 {!notes.length&&<p>No updates yet</p>}{notes.map(n=><button key={n.id} onClick={()=>{dialog.current.close();select(n.page)}}><span>{n.text}<br/><small>{new Date(n.at).toLocaleString('en-IN')}</small></span></button>)}</div></dialog></>
}
