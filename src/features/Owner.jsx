import {Requirements} from './ProjectBrief'
import {downloadReceipt} from './receipt'
import ReferralPanel from './ReferralPanel'
import {Eye,EyeOff,Shield,Briefcase,Users,Globe,Gift,Home,ShoppingBag,ClipboardList,Truck,LifeBuoy,User} from 'lucide-react'
import {Purchase,Tracking,OwnerHero,Inbox} from './OwnerExperience'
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
 return u.hash.slice(1).split('/')[0]
}
const titles={login:'Welcome back',validate:'Register as salon owner',send:'Verify your email',verify:'Enter your email code',password:'Create a password'}
function PasswordField({login}){
 const [visible,show]=useState(false)
 return <div className="owSecret"><label htmlFor="owner-password">Password</label>
 <div><input id="owner-password" type={visible?'text':'password'} required name="password" autoComplete={login?'current-password':'new-password'}/>
 <button type="button" aria-label={visible?'Hide password':'Show password'} aria-pressed={visible} onClick={()=>show(!visible)}>{visible?<EyeOff size={20}/>:<Eye size={20}/>}</button></div>
 {!login&&<small>At least 8 characters with a letter, number and special character.</small>}</div>
}
function Access({login}){
 const [step,next]=useState(location.hash?'validate':'login'),[reset,recover]=useState(false)
 const [link,setLink]=useState(location.hash?location.href:''),[email,setEmail]=useState(''),[ticket,setTicket]=useState('')
 const [busy,wait]=useState(false),[error,say]=useState('')
 async function submit(e){
  e.preventDefault()
  if(busy)return
  const {password,code,...profile}=Object.fromEntries(new FormData(e.currentTarget))
  wait(true);say('')
  try{
   if(!auth)throw Error('Owner sign-in is unavailable.')
   if(step==='login'||step==='password'){
    if(step==='password'){
     if(!validPassword(password))throw Error('Use 8–128 characters with a letter, number and special character.')
     await api('password',{password,ticket,...profile},false)
     next('login')
    }
    let {data,error}=await auth.signInWithPassword({email:email.trim(),password})
    // A review username is not proof of mailbox ownership. Keep recovery on our mailbox.
    if(step==='login'&&error?.code==='invalid_credentials'){
     const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(email.trim().toLowerCase()))
     const name=Array.from(new Uint8Array(bytes),n=>n.toString(16).padStart(2,'0')).join('')
     if(name==='b7f94541b5bc60383232a5547065bbe5dee5c87a310294bd5f27831174dda775'){
      const review=await auth.signInWithPassword({email:'applepai2026+razorpay-review@gmail.com',password})
      data=review.data
      error=review.error
     }
    }
    if(error)throw Error('Check your email and password.')
    history.replaceState(null,'',['?tab=purchase','?tab=referrals'].includes(location.search)?'/owner'+location.search:'/owner');login(data.session)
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
 {step==='validate'&&<><strong className="owNote">Use the registration link from an owner, partner, distributor or ApplePai Admin.</strong><label>Registration link<input required type="url" value={link} onChange={e=>setLink(e.target.value)} placeholder="Paste your invitation here"/></label></>}
 {['login','send'].includes(step)&&<label>Email address<input type="email" required autoComplete="username" value={email} onChange={e=>setEmail(e.target.value)}/></label>}
 {step==='verify'&&<label>Code sent to {email}<input required autoComplete="one-time-code" inputMode="numeric" name="code" pattern="[0-9]{6,10}"/></label>}
 {step==='password'&&!reset&&<><ProfileFields/><details><summary>Receive referral payments · Optional</summary>
 <label>Bank account name<input name="bankName" maxLength={90}/></label>
 <label>UPI ID<input name="upi" placeholder="name@bank"/></label>
 <label>GPay / PhonePe mobile<input name="bankPhone" pattern="[6-9][0-9]{9}"/></label>
 <small>You can also set these up later in Refer & Earn.</small></details></>}
 {['password','login'].includes(step)&&<PasswordField login={step==='login'}/>}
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
 const Icon={admin:Shield,manager:Briefcase,staff:Users,client:Globe}[role]||Globe
 const label=role==='client'?'Public site':role[0].toUpperCase()+role.slice(1)
 const [hint,note]=useState('')
 async function share(){
  try{
   if(navigator.share)await navigator.share({title:label,url:link})
   else{await navigator.clipboard.writeText(link);note('Copied link')}
  }catch(e){if(e.name!=='AbortError')note('Copy the address above to share it.')}
 }
 return <article className="owPanel owApp">
 <div className="owAppHead"><span><Icon/></span><div><h3>{label}</h3><small>{link}</small></div></div>
 {image&&image!=='error'&&<img width="144" height="144" src={image} alt={label+' QR code'}/>}
 <div className="owAppBtns"><a className="owPrimary" href={link} target="_blank" rel="noreferrer">Visit website</a>
 <button onClick={()=>note('Open the app below. On Android, choose Install app from the browser menu. On iPhone, use Share → Add to Home Screen.')}>Install app</button>
 <button onClick={share}>Share link</button>
 {image&&image!=='error'?<a href={image} download={'ApplePai-'+role+'.png'}><Download size={16}/>Download QR</a>:<small>{image?'QR unavailable':'Preparing QR…'}</small>}</div>
 {hint&&<small role="status">{hint}{hint.startsWith('Open the app')&&<a href={link} target="_blank" rel="noreferrer">Open {label} to install ↗</a>}</small>}</article>
}
function SetupPassword(){
 const [busy,set]=useState(false),[error,tell]=useState('')
 async function open(){
  if(busy||!confirm('Only the salon owner should open this link. It can be retrieved once. Continue?'))return
  set(true)
  try{const {url}=await api('activation');location.replace(url)}
  catch(e){tell(e.message);set(false)}
 }
 return <section className="owPanel"><h3>Admin password</h3><p>Owner only · Open once to create your private password.</p>
 <button className="owPrimary" disabled={busy} onClick={open}>Set Admin password</button>{error&&<small>{error}</small>}</section>
}
function receipt(d){
 downloadReceipt({...d,invoice:d.id,reference:d.receipts.map(r=>r.reference).join(', '),date:d.paidAt||d.date,
  summary:d.plan?.total===d.amount?{base:60000,...d.plan}:null})
}
function ProfileFields({p={}}){
 return <>{[['owner','Owner name',100],['phone','Mobile number',10],['salon','Salon name',120],['address','Salon address and city',300]].map(([key,title,n])=>
 <label key={key}>{title}<input name={key} required maxLength={n} defaultValue={p[key]||''} {...(key==='phone'?{type:'tel',pattern:'[6-9][0-9]{9}'}:{})}/></label>)}</>
}

function Workspace({logout}){
 const [d,set]=useState(null),[page,select]=useState(()=>location.search==='?tab=referrals'?'Refer & Earn':new URLSearchParams(location.search).get('tab')==='purchase'?'Purchase':'Home'),[message,tell]=useState(''),[busy,wait]=useState(false)
 useEffect(()=>{
  let active=true,seq=0
  async function refresh(){
   if(document.hidden||busy)return
   const n=++seq
   try{const r=await api('load');if(active&&seq===n){
    set(r)
    if(r.reviewOnly)select(current=>['Home','Purchase'].includes(current)?current:'Purchase')
   }}catch(e){if(active)tell(e.message)}
  }
  refresh()
  const id=setInterval(refresh,12000)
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
   if(op!=='read')tell('Saved successfully')
  }catch(e){tell(e.message||'Try again.')}finally{wait(false)}
 }
 const submit=op=>e=>{e.preventDefault();const f=e.currentTarget,v=Object.fromEntries(new FormData(f));save(op,{...v,years:Number(v.years),quote:!!v.quote},['bug','image'].includes(op)?f:null)}
 const notice=d&&(d.review?'Payment under review':d.verified?'Handover verified':d.confirmed?'Your setup confirmation is with Admin':d.setup?'Please confirm your salon setup':d.handover?'Your dashboard links are ready':d.paid?(d.test?'Test purchase · ₹':'Paid · ₹')+d.amount.toLocaleString('en-IN')+' · '+(d.status||'Awaiting development'):d.captured?'Payment received · Awaiting Admin confirmation':d.testReview?'Test payment under review':d.testComplete?'Test purchase · '+['Awaiting development','Under development','Development ready','Ready for setup','Confirm handover','Handover confirmed','Handover verified'][d.testStage]:d.approved?'Plan confirmed · Ready to purchase':d.plan?'Waiting for plan confirmation':'Select your CRM plan')
 return <div className="owShell adl"><div className="owBar"><Brand/><Inbox {...{d,select,save}}/><ThemeSwitch/><button onClick={logout}><LogOut size={16}/> Sign out</button></div>
 <main className="owBody">{d?.reviewOnly?<section className="owPanel"><strong>ApplePai · Razorpay test checkout</strong><p>Open Purchase to review this sample order and test payment. No money will be transferred or software delivered.</p></section>:<OwnerHero {...{d,notice,select}}/>}
 <nav aria-label="Owner dashboard" style={d?.reviewOnly?{gridTemplateColumns:'1fr 1fr'}:undefined}>{['Home','Purchase','Requirements','Delivery','Support','Refer & Earn','Account'].map((x,i)=>{
 if(d?.reviewOnly&&!['Home','Purchase'].includes(x))return null
 const Icon=[Home,ShoppingBag,ClipboardList,Truck,LifeBuoy,Gift,User][i]
 return <button key={x} aria-pressed={page===x} onClick={()=>{select(x);tell('');window.scrollTo(0,0)}}><Icon size={18}/>{x}</button>})}</nav>
 <div role="status">{busy?'Saving…':message}</div>
 {d&&<>
 {page==='Home'&&<><div id="owner-demo"><Gallery embedded/></div><div id="owner-guide"><SalonCRM embedded/></div></>}
  {page==='Purchase'&&<section className="owPanel"><Purchase {...{d,save,busy}}/><p><Link to="/terms" target="_blank">Terms and Conditions</Link> · <Link to="/privacy" target="_blank">Privacy Policy</Link> · <Link to="/refunds" target="_blank">Cancellation and Refund Policy</Link></p>
 {d.paid&&<><p>Invoice {d.id} · {d.date}</p><button onClick={()=>receipt(d)}><Download/> Download invoice & receipt</button><button onClick={()=>select('Delivery')}>Track delivery</button></>}
 {d.receipts.map((r,i)=><p key={i}>{r.test?'Test · ':''}{r.date} · ₹{r.amount} · {r.reference}</p>)}
 </section>}
 {page==='Requirements'&&<Requirements {...{d,save,busy,submit,message}}/>}
 {page==='Delivery'&&<><section className="owPanel"><Tracking d={d}/>
 {d.testStage===4&&<button className="owPrimary" disabled={busy} onClick={()=>confirm('Confirm this simulated handover?')&&save('testConfirm',{confirm:true})}>Confirm test handover</button>}
 {d.handover&&<><h2>Project setup form</h2><p>Domain expires {d.handover.expiry}{d.until&&' · Free support ends '+d.until}</p>
 <button onClick={()=>window.print()}><Printer/> Print QR codes</button></>}</section>
 {d.handover&&<><div className="owGrid">{d.handover.links.map(x=><QR key={x.role} {...x}/>)}</div>
 {d.hasActivation&&<SetupPassword/>}
 <SalonCRM embedded/>
 <section className="owPanel">{d.paid&&(d.dispatched||d.setup)&&!d.confirmed?<><p>Review all four apps with the salon owner. Confirming completes delivery and releases eligible payouts for Admin review.</p>
 <button disabled={busy} className="owPrimary" onClick={()=>{if(confirm('Have all four apps been set up and demonstrated with the salon owner present?'))save(d.dispatched?'handover':'confirm',{confirm:true})}}><CheckCircle2/> Mark as handover</button></>:<p>{d.confirmed?notice:'Waiting for the setup visit.'}</p>}</section></>}</>}
 {page==='Support'&&<section className="owPanel"><h2>Bug reports</h2>{d.testComplete&&<strong>Test support · Simulated reports only</strong>}{!d.until?<p>Free bug fixes start at handover and last one month.</p>:<form onSubmit={submit('bug')}>
 <strong>{!d.until?'Setup issues are free. Your month of support starts when you confirm handover.':d.free?'One month of free fixes · Ends '+d.until+' (IST)':'Paid support · Request a quote before work starts'}</strong>
 <label>Issue<input name="title" maxLength={120} required/></label><label>How can we reproduce it?<textarea name="description" maxLength={2000} required/></label>
 {!d.free&&<label><input type="checkbox" required name="quote"/> I understand this is a paid support request.</label>}
 <button disabled={busy} className="owPrimary">Report bug</button></form>}
 {d.tickets.map(t=><p key={t.id}>{t.date} · {t.title} · <strong>{t.status}</strong></p>)}</section>}
 {page==='Refer & Earn'&&<ReferralPanel api={api} owner={d}/>}
 {page==='Account'&&<section className="owPanel"><h2>{d.profile?.owner||d.owner}</h2><small style={{overflowWrap:'anywhere'}}>Owner ID · {d.ownerId}</small><p>{d.email}</p>
 <form key={d.ownerId} onSubmit={submit('profile')}><ProfileFields p={d.profile}/><button disabled={busy} className="owPrimary">Save details</button></form><p>Sign out and use “Forgot password?” to verify your email and create a new password.</p><button onClick={logout}>Sign out to reset password</button></section>}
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
