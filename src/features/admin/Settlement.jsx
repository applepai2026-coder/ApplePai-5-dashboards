import {useState} from 'react'
import {appUrl} from '../../pwa'
import {useAdmin} from './ui'
import {ledger,recordTransfer,by} from './model'
import {moneyIN,deliveryStep,steps} from '../ownerPricing'
import {Segments} from '../ReferralPanel'


function Pay({line,name,after,test}){
 const {db,remote}=useAdmin()
 const [bank,set]=useState(),[mark,show]=useState(false),[busy,wait]=useState(false),[error,tell]=useState('')
 const [ready,enable]=useState(false)
 const amount=line.available
 async function open(){
  if(test)return show(true)
  wait(true);tell('')
  try{set((await remote.owner(line.user,'payee')).bank)}catch(e){tell(e.message)}finally{wait(false)}
 }
 async function submit(e){
  e.preventDefault()
  if(busy)return
  const data=new FormData(e.currentTarget),reference=data.get('reference').trim(),file=data.get('proof')
  if(!reference||!file?.size)return tell('Enter the transfer ID and attach a payment screenshot.')
  if(!confirm(test?'Record a simulated payout only? No funds will move.':'Confirm the completed transfer of '+moneyIN(amount)+' to '+name+'?'))return
  wait(true);tell('')
  try{
   const next=structuredClone(db)
   if(test){
    const mediaId=await remote.upload(file,'payouts')
    recordTransfer(next,line,amount,'TEST-'+reference,{mediaId,method:'Test'})
    await remote.save(next)
    return
   }
   const current=(await remote.owner(line.user,'payee')).bank
   if(!current||['name','phone','upi'].some(k=>current[k]!==bank[k]))throw Error('Payout details changed. Recheck the recipient before recording this transfer.')
   const mediaId=await remote.upload(file,'payouts')
   recordTransfer(next,line,amount,reference,{mediaId,method:'UPI'})
   await remote.save(next)
   const path=line.role==='Owner'?'/owner?tab=referrals':'/'+line.role.toLowerCase()+(line.role==='Developer'?'/settings':'')+'?proof=1'
   const text='ApplePai has paid '+moneyIN(amount)+' to '+name+'. Transaction ID '+reference+'. View your screenshot after signing in to ApplePai '+appUrl(path)
   const url='https://wa.me/91'+bank.phone+'?text='+encodeURIComponent(text)
   after({url,file,text})
   location.assign(url)
  }catch(e){tell(e.message)}finally{wait(false)}
 }
 if(!line.direct&&line.role!=='Developer')return <small>Use Finance for legacy team transfers.</small>
 if(!amount||remote?.practice||!remote?.owner||remote.readOnly)return <small>{line.lockReason||'Review reserved funds in Finance'}</small>
 const query=bank&&new URLSearchParams({pa:bank.upi,pn:bank.name,am:amount.toFixed(2),cu:'INR',tn:'ApplePai payout'}).toString().replaceAll('+','%20')
 return <>
 <button disabled={busy} onClick={open}>{test?'Simulate payout':'Pay'} {moneyIN(amount)}</button>
 {error&&<p role="alert">{error}</p>}
 {bank===null&&<small>Ask the recipient to save payout details first.</small>}
 {bank&&<div className="rfEntry">
 <strong>{bank.name} · {bank.phone}</strong>
 <a href={'upi://pay?'+query}>{bank.upi} ↗</a>
 {/Android/i.test(navigator.userAgent)&&<a href={'intent://pay?'+query+'#Intent;scheme=upi;package=com.google.android.apps.nbu.paisa.user;end'}>Open Google Pay</a>}
 <small>Verify the recipient and transfer status in your bank app. Return here after payment.</small>
 <button onClick={()=>show(true)}>Mark as paid</button>
 </div>}
 {mark&&<form onSubmit={submit} onChange={e=>{const f=new FormData(e.currentTarget);enable(!!f.get('proof')?.size&&!!f.get('reference')?.trim())}}>
 <label>Transfer screenshot<input type="file" required name="proof" accept="image/png,image/jpeg,image/webp"/></label>
 <label>Transaction ID<input required name="reference" maxLength={test?115:120} pattern=".*[^ ].*" /></label>
 {ready&&<button disabled={busy}>{test?'Save test payout only':'Record payment & send message'}</button>}</form>}
 </>
}

export function Settlement(){
 const {page,db,directory,go,remote}=useAdmin()
 const [channel,filter]=useState(0),[tab,select]=useState(0),[message,set]=useState(null)
 const sales=page==='sells',lines=ledger(db)
 const owners=new Map(directory.owners.map(o=>[o.sale,o]))
 const labels=['All','Distributors','Partners','Owners']
 const rows=[]
 for(const s of db.s.deals){
  const o=owners.get(s.id)
  const test=!s.paidAt&&!!o?.test_at&&!s.captured
  if(s.status!=='Approved'||(!s.paidAt&&!test)||s.paymentHold)continue
  const channelId=s.referrer?3:s.marketing==='admin'||s.partner==='admin'?0:s.marketing==='distributor'?1:2
  if(sales&&channel&&channel!==channelId)continue
  const p=db.d.projects.find(x=>x.sale===s.id),payment=db.s.payments.find(x=>x.sale===s.id)
  const items=lines.filter(x=>x.role==='Developer'?x.source===p?.id:x.source===payment?.id)
  const verified=test?o.stage===6:s.ownerRequired?!!s.handoverVerified:!!p?.handover
  const settled=verified&&items.every(l=>l.received>=l.amount)
  if(!sales&&test||!!tab!==(sales?verified:settled))continue
  const stage=test?Math.min(o.stage,5):deliveryStep({paid:true,status:p?.status,handover:p?.handover,visit:o?.visit,setup:o?.setup_at,confirmed:o?.confirmed_at})
  const lead=by(db.s.leads,s.lead)
  const nameFor=l=>l.role==='Owner'?owners.get(s.referrer)?.profile?.owner||by(db.s.leads,by(db.s.deals,s.referrer)?.lead)?.owner:
   by(l.role==='Partner'?db.s.partners:db.a.users,l.user)?.name
  rows.push(<article className="rfEntry" key={s.id}>
   <strong>{lead?.name} · {moneyIN(s.approvedTotal??s.price)}</strong>
   <span>{test||s.testPayment?'TEST · ':''}{channelId?labels[channelId]:'Admin'} · {steps[stage]}{stage===5&&!verified?' · Verification pending':''}</span>
   {channelId===0&&<small>Admin retains {moneyIN(s.basePrice===38000?6000:10000)} marketing share</small>}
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
 {sales&&<Segments options={labels} selected={channel} choose={filter}/>}
 <Segments options={sales?['Running','Completed']:['Pending','Paid']} selected={tab} choose={select}/>
 {!sales&&<small>Transfers unlock after verified handover. Simulated purchases stay in Sells.</small>}
 {rows.length?rows:<p>No matching projects.</p>}
 </div>
}
