import {moneyIN} from './ownerPricing'
import {useEffect,useState,useRef} from 'react'
import {ArrowLeft,ArrowRight,Check,ChevronDown,Cloud,Database,Download,Globe2,Layers3,LockKeyhole,Palette,ReceiptText,ShieldCheck,Store} from 'lucide-react'
import './checkout.css'

function orderLines({summary:s,amount}){
 if(!s)return [[Layers3,'Salon CRM','Four web apps',amount]]
 return [
  [Layers3,'Salon CRM',s.branches,s.base],
  [Globe2,'Domain',s.years+(s.years===1?' year':' years'),s.domain],
  [Database,'Supabase','First year',s.database],
  [Palette,'Website design',s.designName+' · '+s.designCode,s.designFee],
  [Cloud,'Media & hosting','25 GB Cloudinary storage',0],
 ]
}

function Summary({data}){
 return <section className="coSummary">
   <h2><ReceiptText/>Order summary</h2>
   <dl>{orderLines(data).map(([Icon,label,detail,value])=>
    <div key={label}>
     <dt><span><Icon/></span><div>{label}<small>{detail}</small></div></dt>
     <dd className={value?'':'coFree'}>{value?moneyIN(value):'Included'}</dd>
    </div>
   )}</dl>
   <div className="coTotal"><b>Order total</b><strong>{moneyIN(data.amount)}</strong></div>
   {data.summary&&<p className="coFoot">Monthly storage charges apply above 25 GB.</p>}
 </section>
}

function Inclusions(){
 return <details className="coIncludes">
  <summary>What’s included <ChevronDown/></summary>
  {['Admin, Manager, Staff and public website apps','Four printable dashboard QR codes','Delivery and on-site setup within three working days of full payment','One month of bug fixes and technical support from handover'].map(item=>
    <p key={item}><Check/>{item}</p>)}
 </details>
}

async function checkoutScript(){
 if(window.Razorpay)return
 await new Promise((resolve,reject)=>{
  const script=document.createElement('script')
  script.src='https://checkout.razorpay.com/v1/checkout.js'
  script.onload=resolve
  script.onerror=()=>reject(new Error('Could not load checkout. Please refresh before retrying.'))
  document.head.appendChild(script)
 })
}
function download(r){
 const file=new Blob([[r.test?'ApplePai · TEST receipt · No funds transferred':'ApplePai · Payment receipt','Salon CRM · '+moneyIN(r.amount)+(r.test?' simulated':' paid'),r.salon,r.owner,r.phone,...orderLines(r).map(([,label,detail,value])=>label+' · '+detail+' · '+moneyIN(value)),'Invoice '+r.invoice,'Razorpay '+r.reference,new Date(r.date).toLocaleString('en-IN',{timeZone:'Asia/Kolkata'})+' IST'].join('\n')],{type:'text/plain'})
 const a=document.createElement('a')
 a.href=URL.createObjectURL(file);a.download='ApplePai-'+r.reference+'.txt';a.click()
 setTimeout(()=>URL.revokeObjectURL(a.href),5000)
}
export default function Checkout(){
 const [data,set]=useState(null),[busy,wait]=useState(true),[error,fail]=useState('')
 const sequence=useRef(0)
 async function run(op='status',result={}){
  const id=++sequence.current
  wait(true);fail('')
  try{
   const res=await fetch('/api/checkout',{method:'POST',headers:{'Content-Type':'application/json'},cache:'no-store',body:JSON.stringify({
    op,link:location.hash.slice(1),payment:result.razorpay_payment_id,signature:result.razorpay_signature
   })})
   const row=await res.json()
   if(id!==sequence.current)return
   if(!res.ok)throw new Error(row.error||'Unable to verify this payment.')
   set(row)
   if(!row.order){wait(false);return}
   await checkoutScript()
   if(id!==sequence.current)return
   let verified=false
   const popup=new window.Razorpay({key:row.key,order_id:row.order,amount:row.amount*100,currency:'INR',name:row.test?'ApplePai TEST':'ApplePai',description:'Salon CRM',theme:{color:'#324dde'},
    prefill:row.test?{}:{name:row.owner,contact:row.phone},
    modal:{ondismiss:()=>{if(!verified)run()}},
    handler:value=>{verified=true;run('verify',value)}})
   popup.open()
  }catch(e){if(id===sequence.current){fail(e.message);wait(false)}}
 }
 useEffect(()=>{
  document.title='Secure payment · ApplePai'
  const refresh=()=>{attempts.current=0;set(null);run()}
  refresh();window.addEventListener('hashchange',refresh)
  return ()=>{sequence.current++;window.removeEventListener('hashchange',refresh)}
 },[])
 const attempts=useRef(0)
 useEffect(()=>{
  if(busy||error||data?.status!=='pending'||attempts.current>=6)return
  const timer=setTimeout(()=>{attempts.current++;run()},5000)
  return ()=>clearTimeout(timer)
 },[data,busy,error])
 const review=data?.status==='review'
 const paid=data?.status==='paid'||data?.status==='confirmed',pending=data?.status==='pending',manual=data?.status==='manual'
 const retry=error||review||pending||manual
 return <main className="coPage">
  <div className="coWrap">
   <header className="coHeader">
    <span><img src="/mark.svg" alt=""/>ApplePai</span>
    <span><LockKeyhole/>Secure checkout</span>
   </header>
   <article className="coCard" aria-busy={busy}>
    {data&&<>
     <div className="coIntro">
      <section className="coHero">
       <div className="coBadge"><span>Salon CRM</span>{data.test&&<b>Test mode</b>}</div>
       <h1>{paid?(data.test?'Test payment successful':'Payment received'):manual?'Balance due':data.test?'Test amount':'Order total'}</h1>
       <strong>{moneyIN(manual?data.balance:data.amount)}</strong>
       <div className="coSalon"><Store/><div>{data.salon}<small>{data.owner}{data.phone?' · '+data.phone:''}</small></div></div>
      </section>
      {data.test&&<p className="coNote" role="status"><ShieldCheck/>{data.simulation?'No money moves. This test won’t settle your invoice or start delivery.':'Simulated payment only. No money moves.'}</p>}
      <Inclusions/>
     </div>
     <Summary data={data}/>
    </>}
    <footer className="coActions">
     {paid&&data.reference&&<><p>Reference · {data.reference}</p><button onClick={()=>download(data)}><Download/>{data.test?'Download test receipt':'Download receipt'}</button></>}
     {data?.status==='confirmed'&&!data.test&&<p>ApplePai has confirmed payment in full. No further payment is due.</p>}
     {manual&&<p>Online checkout is off. Contact ApplePai for bank transfer instructions. If you’ve already paid, share your reference and wait for confirmation.</p>}
     {review&&<p role="alert">This payment is under review. Contact ApplePai before making another payment.</p>}
     {pending&&<p role="status">Awaiting confirmation. Check the status before paying again.</p>}
     {data?.status==='failed'&&<p role="alert">Payment failed. Check your account before trying again.</p>}
     {error&&<p role="alert">{error}</p>}
     {busy?<p role="status">Checking payment securely…</p>:!paid&&(retry?
      <button onClick={()=>run()}>Check status</button>:
      <button onClick={()=>run('order')}><LockKeyhole/>{data.test?'Test payment':'Pay'} · {moneyIN(data.amount)}<ArrowRight/></button>)}
     {data&&<small>Payments are non-refundable except where required by law.</small>}
     {data?.ownerPlan&&!busy&&<a href="/owner?tab=purchase"><ArrowLeft/>Return to Purchase</a>}
    </footer>
   </article>
   <div className="coProvider"><ShieldCheck/> Payments powered by <b>Razorpay</b></div>
  </div>
 </main>
}
