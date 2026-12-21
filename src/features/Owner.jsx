import {useState,useEffect} from 'react'
import {createClient} from '@supabase/supabase-js'
import {Link} from 'react-router-dom'
import {ArrowLeft,ArrowRight,Store,LogOut,Bell,Download,Printer,CheckCircle2} from 'lucide-react'
import {Brand,ThemeSwitch} from '../components/ui'
import {ranges,validPassword} from './ownerRules'
import Gallery from './Gallery'
import {SalonCRM} from './Public'
import '../public.css'
import './showroom.css'
import './owner.css'

const {VITE_SUPABASE_URL:url,VITE_SUPABASE_PUBLISHABLE_KEY:key}=import.meta.env
const auth=url&&key&&createClient(url,key,{auth:{storageKey:'applepai-owner',detectSessionInUrl:false}}).auth
async function api(op,values={},secure=true){
 const token=secure&&(await auth.getSession()).data.session?.access_token
 const res=await fetch('/api/owner',{method:'POST',headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:JSON.stringify({op,...values})})
 const row=await res.json()
 if(!res.ok)throw Error(row.error||'Please try again.')
 return row
}
function invitation(text){
 const u=new URL(text.trim())
 if(u.origin!==location.origin||u.pathname!=='/owner'||!u.hash)throw Error('Use your ApplePai registration link.')
 return u.hash.slice(1)
}
const titles={login:'Welcome back',validate:'Register as salon owner',send:'Verify your email',verify:'Enter your email code',password:'Create a password'}
function Access({login}){
 const [step,next]=useState(location.hash?'validate':'login'),[reset,recover]=useState(false)
 const [link,setLink]=useState(location.hash?location.href:''),[email,setEmail]=useState(''),[ticket,setTicket]=useState('')
 const [busy,wait]=useState(false),[error,say]=useState('')
 async function submit(e){
  e.preventDefault()
  if(busy)return
  const {password,code}=Object.fromEntries(new FormData(e.currentTarget))
  wait(true);say('')
  try{
   if(!auth)throw Error('Owner sign-in is unavailable.')
   if(step==='login'||step==='password'){
    if(step==='password'){
     if(!validPassword(password))throw Error('Use 8–128 characters with a letter, number and special character.')
     await api('password',{password,ticket},false)
     next('login')
    }
    const {data,error}=await auth.signInWithPassword({email:email.trim(),password})
    if(error)throw Error('Check your email and password.')
    history.replaceState(null,'','/owner');login(data.session)
   }else{
    const data=await api(step,{email,code,reset,invite:reset?undefined:invitation(link)},false)
    if(step==='validate'){
     if(!data.ready)throw Error('Your link is valid. Email verification is awaiting ApplePai setup. Please contact your representative.')
     next('send')
    }
    if(step==='send')next('verify')
    if(step==='verify'){setTicket(data.ticket);next('password')}
   }
  }catch(e){say(e.message)}finally{wait(false)}
 }
 function go(s,r=false){next(s);recover(r);say('')}
 return <main className="owAccess"><section className="owPanel">
 <Link to="/"><ArrowLeft size={16}/> ApplePai</Link>
 <div className="owMark"><Store/></div><small>Salon owner</small>
 <h1>{reset&&step==='send'?'Reset password':titles[step]}</h1>
 <form key={step} onSubmit={submit}>
 {step==='validate'&&<><strong className="owNote">You Required Registration Link of Partner Or Distributors Or Admin</strong><label>Registration link<input required type="url" value={link} onChange={e=>setLink(e.target.value)} placeholder="Paste your invitation here"/></label></>}
 {['login','send'].includes(step)&&<label>Email address<input type="email" required autoComplete="username" value={email} onChange={e=>setEmail(e.target.value)}/></label>}
 {step==='verify'&&<label>Code sent to {email}<input required autoComplete="one-time-code" inputMode="numeric" name="code" pattern="[0-9]{6,10}"/></label>}
 {['password','login'].includes(step)&&<label>Password<input type="password" required name="password" autoComplete={step==='login'?'current-password':'new-password'}/>{step==='password'&&<small>At least 8 characters with a letter, number and special character.</small>}</label>}
 <button className="owPrimary" disabled={busy}>{busy?'Please wait…':({login:'Log in',validate:'Register',send:'Send email code',verify:'Verify code',password:'Save password'})[step]}<ArrowRight size={17}/></button>
 </form>
 <div role="alert">{error}</div>
 {step==='login'?<><button onClick={()=>go('validate')}>Register as salon owner</button><button onClick={()=>go('send',true)}>Forgot password?</button></>:<>
 {step==='verify'&&<button onClick={()=>go('send',reset)}>Request another code</button>}
 <button onClick={()=>go('login')}>Back to login</button></>}
 </section></main>
}
function QR({role,link}){
 const [image,set]=useState('')
 useEffect(()=>{import('qrcode').then(q=>q.default.toDataURL(link,{width:960})).then(set).catch(()=>set('error'))},[link])
 return <article className="owPanel"><b>{role==='client'?'Public website':role}</b>
 {image&&image!=='error'&&<><img width="160" src={image} alt={role+' QR code'}/><a href={image} download={'ApplePai-'+role+'.png'}><Download size={16}/> Download QR</a></>}
 <a href={link} target="_blank" rel="noreferrer">{link}</a></article>
}
function receipt(d){
 const text=['ApplePai · Salon CRM','Invoice and payment receipt',d.id,d.salon,d.owner,d.plan.branches,d.plan.years+' year domain','INR '+d.amount,'Paid '+d.paidAt,...d.receipts.map(r=>(r.test?'TEST ONLY · ':'')+r.date+' · INR '+r.amount+' · '+r.reference)].join('\n')
 const a=document.createElement('a')
 a.href=URL.createObjectURL(new Blob([text],{type:'text/plain'}));a.download='ApplePai-receipt.txt';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1500)
}
function Workspace({logout}){
 const [d,set]=useState(null),[page,select]=useState('Home'),[message,tell]=useState(''),[busy,wait]=useState(false)
 useEffect(()=>{
  let active=true,seq=0
  async function refresh(){
   if(document.hidden||busy)return
   const n=++seq
   try{const r=await api('load');if(active&&seq===n)set(r)}catch(e){if(active)tell(e.message)}
  }
  refresh()
  const id=setInterval(refresh,30000)
  window.addEventListener('focus',refresh)
  return ()=>{active=false;clearInterval(id);window.removeEventListener('focus',refresh)}
 },[busy])
 async function save(op,values={},form){
  if(busy)return
  wait(true);tell('')
  try{
   if(op==='image'){
    if(values.file.size>2000000)throw Error('Choose an image under 2 MB.')
    values.file=await new Promise((ok,no)=>{const reader=new FileReader();reader.onload=()=>ok(reader.result);reader.onerror=no;reader.readAsDataURL(values.file)})
   }
   const result=await api(op,values)
   if(result.link){location.assign('/pay#'+result.link);return}
   if(form)form.reset()
   tell('Saved successfully')
  }catch(e){tell(e.message||'Try again.')}finally{wait(false)}
 }
 const submit=op=>e=>{e.preventDefault();const f=e.currentTarget,v=Object.fromEntries(new FormData(f));save(op,{...v,years:Number(v.years),quote:!!v.quote},['bug','image'].includes(op)?f:null)}
 const notice=d&&(d.review?'Payment under review':d.verified?'Handover verified':d.confirmed?'Your setup confirmation is with Admin':d.setup?'Please confirm your salon setup':d.handover?'Your dashboard links are ready':d.paid?'Purchase successful · ₹60,000 received':d.captured?'Payment received · Awaiting Admin confirmation':d.approved?'Plan confirmed · Ready to purchase':d.plan?'Waiting for plan confirmation':'Select your CRM plan')
 return <div className="owShell adl"><div className="owBar"><Brand/><ThemeSwitch/><button onClick={logout}><LogOut size={16}/> Sign out</button></div>
 <main className="owBody"><div className="owHero"><small>Salon owner · ApplePai</small><h1>{d?.salon||'Your workspace'}</h1>
 {notice&&<button onClick={()=>select(d.handover?'Delivery':'Purchase')}><Bell size={16}/>{notice}</button>}</div>
 <nav aria-label="Owner dashboard">{['Home','Purchase','Requirements','Delivery','Support','Account'].map(x=><button key={x} aria-pressed={page===x} onClick={()=>{select(x);tell('');window.scrollTo(0,0)}}>{x}</button>)}</nav>
 <div role="status">{busy?'Saving…':message}</div>
 {d&&<>
 {page==='Home'&&<><Gallery embedded/><SalonCRM embedded/></>}
 {page==='Purchase'&&<section className="owPanel"><small>Admin · Manager · Staff · Public website</small><h2>Salon CRM · ₹60,000</h2>
 <p>Invoice {d.id} · {d.date}</p>
 {d.approved?<strong>{d.plan.branches} · {d.plan.years} year domain · Confirmed</strong>:<form key={JSON.stringify(d.plan)} onSubmit={submit('plan')}>
 <p>Choose your preferences. Admin will confirm your plan before payment.</p>
 <label>Branches<select name="branches" defaultValue={d.plan?.branches}>{ranges.map(x=><option key={x}>{x}</option>)}</select></label>
 <label>Domain term<select name="years" defaultValue={d.plan?.years}>{[1,2,3].map(n=><option key={n} value={n}>{n} year{n>1?'s':''}</option>)}</select></label>
 <button disabled={busy} className="owPrimary">{d.plan?'Update preferences':'Request confirmation'}</button></form>}
 {d.paid?<button onClick={()=>receipt(d)}><Download/> Download invoice & receipt</button>:d.approved&&!d.review&&!d.captured&&(d.online?<button className="owPrimary" onClick={()=>save('checkout')} disabled={busy}>Open checkout</button>:<p>Online payments are disabled. Contact ApplePai for verified bank transfer instructions.</p>)}
 {d.receipts.map((r,i)=><p key={i}>{r.test?'Test · ':''}{r.date} · ₹{r.amount} · {r.reference}</p>)}
 </section>}
 {page==='Requirements'&&<section className="owPanel"><h2>Build your salon website</h2><form onSubmit={submit('requirements')}>
 <label>Services and prices<textarea name="services" maxLength={10000} defaultValue={d.requirements.services} placeholder="Haircut · ₹500"/></label>
 <label>Website content and setup notes<textarea name="website" maxLength={10000} defaultValue={d.requirements.website} placeholder="About your salon, hours, branches and contact details"/></label>
 <button className="owPrimary" disabled={busy}>Save requirements</button></form>
 <form onSubmit={submit('image')}><label>Salon photos · up to 20, 2 MB each<input type="file" name="file" accept="image/jpeg,image/webp,image/png" required/></label>
 <button disabled={busy}>Upload photo</button></form><div className="owGrid">{d.images.map((src,i)=><img key={i} alt={'Salon photo '+(i+1)} src={src}/>)}</div></section>}
 {page==='Delivery'&&<><section className="owPanel"><h2>{d.status||'Awaiting development'}</h2>
 {d.handover&&<><p>Domain expires {d.handover.expiry} · Free support ends {d.until}</p>
 {d.setup&&!d.confirmed?<button disabled={busy} className="owPrimary" onClick={()=>{if(confirm('Have all four apps been set up and demonstrated at your salon?'))save('confirm',{confirm:true})}}><CheckCircle2/> Handover completed successfully</button>:<p>{d.confirmed?notice:'Your sales representative will confirm on-site setup.'}</p>}
 <button onClick={()=>window.print()}><Printer/> Print QR codes</button></>}</section>
 <div className="owGrid">{d.handover?.links.map(x=><QR key={x.role} {...x}/>)}</div></>}
 {page==='Support'&&<section className="owPanel"><h2>Bug reports</h2>{!d.handover?<p>Free bug fixes start at handover and last one month.</p>:<form onSubmit={submit('bug')}>
 <strong>{d.free?'Free fixes until '+d.until:'Paid support · Request a quote before work starts'}</strong>
 <label>Issue<input name="title" maxLength={120} required/></label><label>How can we reproduce it?<textarea name="description" maxLength={2000} required/></label>
 {!d.free&&<label><input type="checkbox" required name="quote"/> I understand this is a paid support request.</label>}
 <button disabled={busy} className="owPrimary">Report bug</button></form>}
 {d.tickets.map(t=><p key={t.id}>{t.date} · {t.title} · <strong>{t.status}</strong></p>)}</section>}
 {page==='Account'&&<section className="owPanel"><h2>{d.owner}</h2><p>Sign out and use “Forgot password?” to verify your email and create a new password.</p><button onClick={logout}>Sign out to reset password</button></section>}
 </>}
 </main></div>
}
export default function Owner(){
 const [session,login]=useState(undefined)
 useEffect(()=>{document.title='Salon owner | ApplePai'},[])
 useEffect(()=>{
  if(!auth){login(null);return}
  const {data}=auth.onAuthStateChange((_,s)=>login(s))
  return ()=>data.subscription.unsubscribe()
 },[])
 if(session===undefined)return <p role="status">Opening your salon…</p>
 if(!session)return <Access login={login}/>
 return <Workspace logout={async()=>{await auth.signOut({scope:'local'});location.replace('/')}}/>
}
