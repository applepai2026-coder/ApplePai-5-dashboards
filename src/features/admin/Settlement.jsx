import {MonthTotal} from '../SaleProgress'
import {saleKind,balance} from '../saleStatus'
import {useRef,useState} from 'react'
import {appUrl} from '../../pwa'
import {useAdmin} from './ui'
import {ledger,recordTransfer,by} from './model'
import {moneyIN,deliveryStep,steps} from '../ownerPricing'
import {canDevelop} from '../business'
import {useProjectEditor} from './Operations'
import OwnerActions from '../OwnerActions'
import {BuildActions} from '../ProjectBrief'
import {Brief,Contact} from '../OwnerBrief'
import {Segments} from '../ReferralPanel'


function Pay({line,name,after,test}){
 const {db,remote}=useAdmin()
 const dialog=useRef()
 const [bank,set]=useState(),[busy,wait]=useState(false),[error,tell]=useState('')
 const amount=line.available
 async function open(done){
  if(busy)return
  wait(true);tell('')
  try{
   if(!test){
    const current=(await remote.owner(line.user,'payee')).bank
    set(current)
    if(!current)return tell('Ask the recipient to add payout details first.')
    if(bank&&bank.upi!==current.upi)return tell('UPI details changed. Verify the recipient before proceeding.')
    if(!done){
     const query=new URLSearchParams({pa:current.upi,pn:current.name,am:amount.toFixed(2),cu:'INR',tn:'ApplePai payout'}).toString().replaceAll('+','%20')
     location.assign(/Android/i.test(navigator.userAgent)?'intent://pay?'+query+'#Intent;scheme=upi;package=com.google.android.apps.nbu.paisa.user;end':/iPhone|iPad/.test(navigator.userAgent)?'gpay://upi/pay?'+query:'upi://pay?'+query)
     return
    }
   }
   dialog.current.showModal()
  }catch(e){tell(e.message)}finally{wait(false)}
 }
 async function submit(e){
  e.preventDefault()
  if(busy)return
  const data=new FormData(e.currentTarget),file=data.get('proof')
  const message=data.get('message').trim(),reference=(test?'TEST-':'')+data.get('reference').trim()
  if(!message||!data.get('reference').trim()||!file?.size)return tell('Fill all three fields.')
  wait(true);tell('')
  try{
   if(!test){
    const current=(await remote.owner(line.user,'payee')).bank
    if(!current||['name','phone','upi'].some(k=>current[k]!==bank[k]))throw Error('Payout details changed. Verify the recipient again.')
   }
   const next=structuredClone(db)
   const mediaId=await remote.upload(file,'payouts')
   recordTransfer(next,line,amount,reference,{mediaId,message,method:test?'Test':'UPI'})
   await remote.save(next)
   dialog.current?.close()
   if(test)return
   const path=line.role==='Owner'?'/owner?tab=referrals':'/'+line.role.toLowerCase()+(line.role==='Developer'?'/settings':'')+'?proof=1'
   const text=message+' Transaction ID '+reference+'. View your screenshot after signing in to ApplePai '+appUrl(path)
   const url='https://wa.me/91'+bank.phone+'?text='+encodeURIComponent(text)
   after({url,file,text})
   location.assign(url)
  }catch(e){tell(e.message)}finally{wait(false)}
 }
 if(!line.direct&&line.role!=='Developer')return <small>Use Finance for legacy team transfers.</small>
 if(!amount||remote?.practice||!remote?.owner||remote.readOnly)return <small>{line.lockReason||'Review reserved funds in Finance'}</small>
 return <>
 <div className="rfActions">
 <button disabled={busy||test} onClick={()=>open(false)}>{test?'Test only':'Pay'} · {moneyIN(amount)}</button>
 <button disabled={busy} onClick={()=>open(true)}>{test?'Simulate Done':'Done'}</button></div>
 {bank&&<small>{bank.name} · {bank.upi} · {bank.phone}</small>}
 {error&&<p role="alert">{error}</p>}
 <dialog ref={dialog} className="odDialog" aria-label="Record payout">
 <form className="odCard" onSubmit={submit}>
 <strong>{test?'Simulation only · No funds transferred':'Confirm bank transfer'} · {moneyIN(amount)}</strong>
 <small>{name} · {bank?.upi}</small>
 <label>Transaction ID<input required name="reference" maxLength={test?115:120}/></label>
 <label>Payment screenshot<input type="file" required name="proof" accept="image/png,image/jpeg,image/webp"/></label>
 <label>Payment message<textarea name="message" required maxLength={500} defaultValue={(test?'Simulated payout of ':'ApplePai has paid ')+moneyIN(amount)+' to '+name+'.'}/></label>
 {error&&<p role="alert">{error}</p>}
 <div className="rfActions"><button disabled={busy} type="button" onClick={()=>dialog.current.close()}>Cancel</button>
 <button disabled={busy}>{busy?'Saving…':test?'Record simulation':'Send'}</button></div></form></dialog>
 </>
}

function SaleCard({edit,s,o,p,lead,items,nameFor,stage,test,verified,channel}){
 const {db,remote,tell,form,commit}=useAdmin()

 const [busy,set]=useState(false)
 const seller=by(db.s.partners,s.partner)||by(db.a.users,s.partner)
 const total=s.approvedTotal??o?.plan?.total??s.price
 const running=!verified&&!test
 function ready(){
  if(p.setupSeal||p.handover)return release()
  form('Project setup form',[
   ['admin','Admin URL','url'],['manager','Manager URL','url'],['staff','Staff URL','url'],['client','Public site URL','url'],
   ['expiry','Domain expiry','date'],['activation','One-time setup URL on Admin domain','url']
  ],setup=>release(setup),'Ready for setup')
 }
 async function release(setup){
  set(true)
  try{
   await remote.owner(s.id,'ready',{setup})
   await remote.refresh()
   tell('Ready for setup · Seller notified')
  }catch(e){tell(e.message)}finally{set(false)}
 }
 return <article className="rfEntry apSale">
  <div className="apSaleTop"><div><small>{test||s.testPayment?'TEST · ':''}{channel} · {verified?'Completed':steps[stage]}</small>
  <h3>{o?.profile?.salon||lead?.name}</h3></div>
  <div><small>{test||s.testPayment?'Simulated':'Paid'}</small><strong>{moneyIN(total)}</strong></div></div>
  {stage===5&&!verified&&<b>Owner confirmed · Verification pending</b>}
  <div className="apPeople">
   <div><span>Setup · {seller?.name||s.marketing}</span><b>{seller?.role||'Partner'}</b></div>
   {items.map(l=><div key={l.id}><span>{l.role} · {nameFor(l)||l.role}</span><b>{l.amount>l.received?moneyIN(l.amount-l.received)+' pending':'Paid'}</b></div>)}
  </div>
  <details><summary>View all details</summary>
   <p>Owner · {o?.profile?.owner||lead?.owner} · {o?.owner_id}</p>
   <Contact phone={o?.profile?.phone||lead?.phone}/>
   <p>Order · {s.id} · {s.paidAt||o?.test_at}</p>
   {o?.plan&&<p>{o.plan.branches} · Domain {o.plan.years} yr · Design {o.plan.designCode||'AP0001'}</p>}
   <p>{o?.profile?.address||lead?.area} · {s.scope}</p>
   <p>Development · {p?p.status+' · '+(by(db.a.users,p.developer)?.name||'Admin')+' · Due '+p.due:'Unassigned'}</p>
   {o?.visit&&<p>Setup · {o.visit.name} · {o.visit.phone} · {new Date(o.visit.time).toLocaleString('en-IN',{timeZone:'Asia/Kolkata'})} IST</p>}
  </details>
  {running&&<div className="apSaleButtons">
   {!p&&canDevelop(s)&&<button onClick={()=>edit(null,s.id)}>Assign developer</button>}
   {p?.selfDevelopment&&canDevelop(s)&&p.status==='New assignment'&&<button onClick={()=>commit('Development started',()=>{
    p.status='In progress'
    p.events.unshift({time:Date.now(),date:new Date(Date.now()+19800000).toISOString().slice(0,10),text:'Development started'})
   })}>Start project</button>}
   {p?.selfDevelopment&&<BuildActions remote={remote} p={p}/>}
   {o?.owner_id&&!p?.selfDevelopment&&<Brief remote={remote} sale={s.id} admin received={o.has_brief}/>}
   {o?.owner_id&&p?.status==='Completed'&&!s.setupReadyAt&&!o.visit&&<button className="apReady" disabled={busy} onClick={ready}>Ready for setup</button>}
  </div>}
  {running&&s.ownerRequired&&<OwnerActions remote={remote} sale={s} number={o?.profile?.phone||lead?.phone}/>}
 </article>
}

export function Settlement(){
 const {page,db,directory,go,remote}=useAdmin()
 const [channel,filter]=useState(0),[tab,select]=useState(0),[message,set]=useState(null)
 const edit=useProjectEditor(true)
 const sales=page==='sells',lines=ledger(db)
 const owners=new Map(directory.owners.map(o=>[o.sale,o]))
 const labels=['Partners','Owners','Distributors','Self']
 const [month,changeMonth]=useState('')
 const groups=[0,0,0,0]
 let total=0
 const rows=[],counts=[0,0]
 for(const s of db.s.deals){
  const o=owners.get(s.id)
  const test=!s.paidAt&&!!o?.test_at&&!s.captured
  if(s.status!=='Approved'||(!s.paidAt&&!test)||s.paymentHold)continue
  const channelId=labels.indexOf(saleKind(s,'Admin',remote?.me.id||'admin'))
  groups[channelId]++
  if(sales&&channel!==channelId)continue
  if(!sales&&month&&!String(s.paidAt||'').startsWith(month))continue
  const p=db.d.projects.find(x=>x.sale===s.id),payment=db.s.payments.find(x=>x.sale===s.id)
  const items=lines.filter(x=>x.role==='Developer'?x.source===p?.id:x.source===payment?.id)
  const verified=test?o.stage===6:s.ownerRequired?!!s.handoverVerified:!!p?.handover
  const settled=verified&&items.every(l=>l.received>=l.amount)
  if(sales)counts[Number(verified)]++
  if(!sales&&test||!!tab!==(sales?verified:settled))continue
  if(!sales)total+=items.reduce((n,l)=>n+(tab?l.received:balance(l.amount,l.received)),0)
  const stage=test?Math.min(o.stage,5):deliveryStep({paid:true,setupReadyAt:s.setupReadyAt,status:p?.status,handover:p?.handover,visit:o?.visit,setup:o?.setup_at,confirmed:o?.confirmed_at})
  const lead=by(db.s.leads,s.lead)
  const nameFor=l=>l.role==='Owner'?owners.get(s.referrer)?.profile?.owner||by(db.s.leads,by(db.s.deals,s.referrer)?.lead)?.owner:
   by(l.role==='Partner'?db.s.partners:db.a.users,l.user)?.name
  if(sales){
   rows.push(<SaleCard key={s.id} edit={edit} {...{s,o,p,lead,stage,test,verified,items,nameFor}} channel={labels[channelId]}/>)
   continue
  }
  rows.push(<article className="rfEntry apSale" key={s.id}>
   <div className="apSaleTop"><div><small>{p?.name||'Salon CRM'}</small><h3>{o?.profile?.salon||lead?.name}</h3></div>
   <div><small>{s.testPayment?'Simulated':'Owner paid'}</small><strong>{moneyIN(s.approvedTotal??s.price)}</strong></div></div>
   <div className="apPeople"><div><span>{o?.profile?.owner||lead?.owner}</span><b>{verified?'Handed over':p?.status||'Awaiting assignment'}</b></div>
   <div><span>Outstanding</span><b>{moneyIN(items.reduce((n,l)=>n+Math.max(0,l.amount-l.received),0))}</b></div></div>
   <span>{test||s.testPayment?'TEST · ':''}{labels[channelId]} · {steps[stage]}{stage===5&&!verified?' · Verification pending':''}</span>
   {channelId===3&&<small>Admin retains {moneyIN(s.basePrice===38000?6000:10000)} marketing share</small>}
   {!sales&&items.map(l=><div key={l.id} className="rfEntry">
    <b>{l.role} · {nameFor(l)||l.role} · {moneyIN(l.amount)}</b>
    {l.received>=l.amount?<small>Paid in full</small>:verified?<Pay test={s.testPayment} line={l} name={nameFor(l)||l.role} after={set}/>:<small>Locked until handover verification</small>}
    {db.a.payouts.filter(x=>x.item===l.id).map(t=><button key={t.id} disabled={!t.mediaId} onClick={async()=>location.assign(await remote.proof(t.mediaId))}>{t.reference} · {moneyIN(t.amount)} · Proof</button>)}
   </div>)}
   {!sales&&!items.length&&<small>No external payment due</small>}
   <button onClick={()=>go(test?'projects?group=Development&stage=Test+purchases':'projects?deal='+encodeURIComponent(s.id))}>View project</button>
  </article>)
 }
 return <div className="rfPanel">
 {message&&<div className="rfEntry" role="status"><a href={message.url}>Open WhatsApp message</a>
 {navigator.canShare?.({files:[message.file]})&&<button onClick={()=>navigator.share({text:message.text,files:[message.file]}).catch(()=>{})}>Share screenshot and message</button>}</div>}
 {sales&&<Segments options={labels.map((label,i)=>label+' · '+groups[i])} selected={channel} choose={filter}/>}
 <Segments options={sales?['Running · '+counts[0],'Completed · '+counts[1]]:['Pending','Paid']} selected={tab} choose={select}/>
 {!sales&&<MonthTotal {...{month,amount:total,count:rows.length}} change={changeMonth} label={tab?'Paid to associates':'Outstanding · Includes locked shares'}/>}
 {!sales&&<small>Payouts unlock at handover. Test orders allow simulation only.</small>}
 {rows.length?rows:<p>No matching projects.</p>}
 </div>
}
