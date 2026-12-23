import {moneyIN} from './ownerPricing'
import {useEffect,useState,useRef} from 'react'
import './projects.css'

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
 const file=new Blob([[r.test?'ApplePai · TEST receipt · No funds transferred':'ApplePai · Payment receipt','Salon CRM · '+moneyIN(r.amount)+' paid',r.salon,r.owner,r.phone,'Invoice '+r.invoice,'Razorpay '+r.reference,new Date(r.date).toLocaleString('en-IN',{timeZone:'Asia/Kolkata'})+' IST'].join('\n')],{type:'text/plain'})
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
 return <main className="pjCheckout"><article>
 <strong>ApplePai · Salon CRM</strong>
 {data?.test&&<strong className="pjTest" role="status">TEST MODE · Simulated payment only. No money moves.</strong>}
 <h1>{paid?(data.test?'Test payment successful':'Payment received'):data?.salon||'Secure payment'}</h1>
 {data&&<>
 <p>{paid&&data.salon+' · '}{data.owner}{data.phone?' · '+data.phone:''}</p>
 <div className="pjMoney"><div>{data.simulation?'Test amount':paid?'Paid in full':'One-time purchase'}<strong>{data?moneyIN(data.amount):"…"}</strong></div></div>
 {data.simulation&&<p>Test only. This does not pay your invoice or start delivery.</p>}
 <div>What’s included<ul><li>Admin, Manager, Staff and public website apps</li><li>On-site setup and delivery within three working days of payment</li><li>Four dashboard QR codes</li><li>One month of free bug fixes and technical support</li></ul></div>
 <p>Payments are non-refundable except where required by law.</p>
 {paid&&data.reference&&<><p>Reference · {data.reference}</p><button onClick={()=>download(data)}>{data.test?'Download test receipt':'Download receipt'}</button></>}
 {data.status==='confirmed'&&<p>ApplePai has confirmed payment in full. No further payment is due.</p>}
 {manual&&<><h2>Balance due · ₹{data.balance.toLocaleString('en-IN')}</h2><p>Online checkout is off. Contact your ApplePai representative for verified bank transfer instructions. If you’ve already paid, share your transfer reference and wait for confirmation.</p></>}
 {review&&<p role="alert">This payment is under review. Contact ApplePai before making another payment.</p>}
 {pending&&<p>Awaiting confirmation. Please check the status before making another payment.</p>}
 {data.status==='failed'&&<p>Payment failed. Check your account before trying again.</p>}</>}
 {error&&<p role="alert">{error}</p>}
 {busy?<p role="status">Checking payment securely…</p>:!paid&&(error||review||pending||manual?<button onClick={()=>run()}>Check status</button>:<button onClick={()=>run('order')}>{(data?.test?'Test payment · ':'Pay ')+moneyIN(data?.amount)}</button>)}
 {data?.ownerPlan&&!busy&&<a href="/owner?tab=purchase">Return to Purchase</a>}
 </article></main>
}
