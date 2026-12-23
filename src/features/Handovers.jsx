import {useEffect,useState} from 'react'
import {Bell,Truck} from 'lucide-react'
import OwnerActions from './OwnerActions'
import {businessDate,plusWorkdays} from './projectRules'
import './handovers.css'

const labels=['Payment received','Under development','Development ready','Ready for setup','Awaiting owner confirmation','Owner confirmed']
const actions=['Start development','Mark development ready','Release for setup','Mark setup complete',null,'Verify handover']
export default function Handovers({remote,expanded=false}){
 const [rows,set]=useState([]),[error,tell]=useState(''),[busy,wait]=useState(false),[version,reload]=useState(0)
 const enabled=!!remote?.deliveries&&!remote.readOnly&&!remote.practice
 const me=remote?.me
 useEffect(()=>{
  if(!enabled)return
  let stop=false,timer
  async function load(){
   const data=await remote.deliveries()
   if(stop)return
   if(data?.items)set(data.items)
   else timer=setTimeout(load,15000)
  }
  load()
  return ()=>{stop=true;clearTimeout(timer)}
 },[me?.id,enabled,remote?.revision,version])
 if(!enabled||!rows.length)return null
 async function advance(row){
  if(!confirm('Test only · '+actions[row.stage]+' for '+row.name+'?'))return
  wait(true);tell('')
  try{
   await remote.owner(row.id,'advanceTest',{stage:row.stage})
   reload(n=>n+1)
   await remote.refresh()
  }catch(e){tell(e.message)}finally{wait(false)}
 }
 return <details className="apHandover" open={expanded}>
  <summary><Bell size={18}/>Product handover · {rows.length}<small role="status">{rows[0].test||rows[0].testPayment?'Test purchase':'Purchase'} · {rows[0].name}</small></summary>
  {error&&<p role="alert">{error}</p>}
  {rows.map(r=>{
   const mine=r.partner===me.id,admin=me.role==='Admin'
   const can=r.stage===3?mine:admin
   return <article key={r.id}>
    <strong>{r.testPayment?'TEST · ':''}{r.name}</strong>
    <b>{r.test?'TEST · '+labels[r.stage]:r.status}</b>
    <span><Truck size={16}/> {mine?'Your setup':me.role==='Distributor'?'Oversee partner setup':'Follow up with seller'} · {r.seller} · Due {plusWorkdays(businessDate(new Date(r.at)))}</span>
    {r.visit&&<small>{r.visit.name} · {new Date(r.visit.time).toLocaleString('en-IN',{timeZone:'Asia/Kolkata'})} IST</small>}
    {r.test?<>{can&&actions[r.stage]&&<button disabled={busy} onClick={()=>advance(r)}>Test · {actions[r.stage]}</button>}</>:
      (mine||admin)&&<OwnerActions sale={r} remote={remote}/>}
   </article>
  })}
 </details>
}
