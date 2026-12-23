import {canRelease} from '../src/features/ownerPricing.js'
import {isDeepStrictEqual as same} from 'node:util'
import {randomUUID} from 'node:crypto'
import {businessDate} from '../src/features/projectRules.js'
import {approvalDue,categories,methods,paise,referenceKey,validMoney} from '../src/features/financeRules.js'

function requireValid(test,status=422){
  if(!test)throw Object.assign(Error('Invalid finance record'),{status})
}
const validDate = value => typeof value==='string' && /^\d{4}-\d{2}-\d{2}$/.test(value) &&
  Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0,10)===value && value<=businessDate()
const text = (s,max=140)=>typeof s==='string' && s.trim() && s.length<=max
export function claimExpense(db,view,me,input){
  requireValid(['Partner','Distributor','Developer'].includes(me.role),403)
  const {category,date,vendor,amount,notes='',project,proof='',mediaId}=input
  requireValid(categories.includes(category)&&validDate(date)&&text(vendor)&&validMoney(amount)&&amount>0)
  requireValid(typeof notes==='string'&&notes.length<=600&&typeof proof==='string'&&proof.length<=255)
  const target=me.role==='Developer'?view.projects:view.leads
  const owner=target.find(r=>r.id===project)
  requireValid(project==='overhead'||owner,403)
  requireValid((!proof&&!mediaId)||(proof&&text(mediaId,64)))
  const row={id:randomUUID(),claimant:me.id,category,date,amount,notes,vendor:vendor.trim(),project,
    projectName:owner?.name||'Company overhead',status:'Pending',proof,submitted:businessDate()}
  if(mediaId)row.mediaId=mediaId
  db.a.expenses.unshift(row)
  return row
}
export function personalFinance(db,me){
  const expenses=db.a.expenses.filter(e=>e.claimant===me.id)
  const legacy=new Set()
  if(me.role==='Developer')for(const job of db.d.projects)if(job.developer===me.id)legacy.add(job.id)
  if(me.role==='Partner')for(const p of db.s.payments)if(p.direct&&p.partner===me.id)legacy.add(p.id+'Partner')
  if(me.role==='Distributor'){
    const teams=new Set(db.s.teams.filter(t=>t.distributor===me.id).map(t=>t.id))
    for(const p of db.s.payments)if(teams.has(p.team)){
      legacy.add(p.id+'Distributor')
      if(!p.direct)legacy.add(p.id+'Partner')
    }
  }
  const transfers=db.a.payouts.filter(r=>r.payee===me.id||(!r.payee&&legacy.has(r.item))).map(({id,item,name,amount,date,reference,method,reason,mediaId,message})=>
    ({id,item,name,amount,date,reference,method,reason,...(message?{message}:{}),...(mediaId?{mediaId}:{})}))
  return {expenses,transfers}
}
function notify(db,member,message){
  const row={id:randomUUID(),date:businessDate(),text:message}
  if(db.a.users.some(u=>u.id===member&&u.role==='Developer'))
    db.d.notices.unshift({...row,developer:member})
  else db.s.alerts.unshift({...row,recipient:member,page:'Earnings'})
}
export function checkFinance(previous,db,actor){
  const {a,s,d}=db
  const originals=rows=>new Map(rows.map(r=>[r.id,r]))
  const expenses=originals(previous.a.expenses)
  const receipts=originals(previous.a.receipts)
  const payouts=originals(previous.a.payouts)
  const requests=originals(previous.a.requests)
  const references=new Map()
  function reserve(row,existing,group){
    const key=referenceKey(row.reference)
    if(!existing)requireValid(text(row.reference,120)&&key,422)
    if(references.has(key)&&!existing)requireValid(group&&group===references.get(key),409)
    references.set(key,group)
  }
  for(const r of previous.a.receipts)if(r.status!=='Rejected')reserve(r,true)
  for(const r of previous.a.payouts)reserve(r,true)
  for(const e of expenses.values())if(e.reimbursement)reserve(e.reimbursement,true)
  const changedInvoices=new Set()
  for(const r of a.receipts){
    const old=receipts.get(r.id)
    if(!old){
      requireValid(validMoney(r.amount)&&!r.provider&&(!r.method||methods.includes(r.method))&&(!r.date||validDate(r.date)))
      changedInvoices.add(r.invoice)
      reserve(r,false)
    }else if(old.status!==r.status){
      requireValid(old.status==='Pending'&&['Verified','Rejected'].includes(r.status))
      changedInvoices.add(r.invoice)
      r.reviewedBy=actor.id
      r.reviewedAt=businessDate()
    }
  }
  for(const id of changedInvoices){
    let received=0,awaiting=0,refunds=0
    for(const r of a.receipts.filter(r=>r.invoice===id)){
      if(r.status==='Verified')received+=paise(r.amount)
      if(r.status==='Pending'){
        if(r.amount>0)awaiting+=paise(r.amount)
        else refunds-=paise(r.amount)
      }
    }
    const invoice=a.invoices.find(i=>i.id===id)
    if(previous.a.invoices.find(i=>i.id===id)?.paidAt&&!invoice.paidAt){
      const split=s.payments.find(p=>p.sale===id)
      if(split){
        const owner=s.teams.find(t=>t.id===split.team)?.distributor
        const inform=(who,amount)=>{
          if(who)notify(db,who,'Customer payment reversed · '+(s.leads.find(l=>l.id===split.lead)?.name||'Salon')+
            (amount?' · Review ₹'+amount+' already paid':' · Commission on hold'))
        }
        if(split.amount)inform(owner,split.paid)
        if(split.partnerAmount)inform(split.partner,split.partnerPaid)
      }
    }
    requireValid(received+awaiting<=paise(a.invoices.find(i=>i.id===id).amount)&&refunds<=received)
  }
  for(const e of a.expenses){
    const old=expenses.get(e.id)
    if(!old){
      requireValid(!e.claimant&&!e.reimbursement&&e.status==='Pending'&&text(e.vendor)&&text(e.category)&&validDate(e.date)&&validMoney(e.amount)&&e.amount>0)
      requireValid(e.project==='overhead'||d.projects.some(p=>p.id===e.project)||s.leads.some(l=>l.id===e.project))
      e.submittedBy=actor.id
      continue
    }
    expenses.delete(e.id)
    if(same(e,old))continue
    if(old.status==='Pending'){
      requireValid(['Approved','Rejected'].includes(e.status)&&same(e,{...old,status:e.status,...(e.reason?{reason:e.reason}:{})}))
      if(e.status==='Rejected')requireValid(text(e.reason,1200))
      e.reviewedBy=actor.id
      e.reviewedAt=businessDate()
      if(e.claimant)notify(db,e.claimant,'Expense '+e.status.toLowerCase()+' · '+e.vendor+' · ₹'+e.amount)
    }else{
      const r=e.reimbursement
      requireValid(approvalDue(old)&&r&&same(e,{...old,reimbursement:r}))
      requireValid(methods.includes(r.method)&&validDate(r.date)&&r.date>=e.date)
      reserve(r,false)
      e.reimbursement={method:r.method,date:r.date,reference:r.reference.trim(),recordedBy:actor.id}
      notify(db,e.claimant,'Reimbursed ₹'+e.amount+' · '+e.vendor+' · '+r.reference)
    }
  }
  requireValid(!expenses.size)
  const lines=new Map()
  for(const p of s.payments){
    const sale=s.deals.find(sale=>sale.id===p.sale)
    const owner=sale?.referrer?sale.upstream:s.teams.find(t=>t.id===p.team)?.distributor
    lines.set(p.id+'Distributor',{user:owner,available:p.eligible-p.paid,source:p})
    lines.set(p.id+'Partner',{user:sale?.referrer?'owner:'+sale.referrer:p.direct?p.partner:owner,available:p.partnerEligible-p.partnerFunded,source:p})
  }
  for(const p of d.projects){
    const paid=p.payment==='Received'?p.fee:p.partial||0
    lines.set(p.id,{user:p.developer,sale:p.sale,available:canRelease(s.deals.find(x=>x.id===p.sale))&&p.status==='Completed'?p.fee-paid:0})
  }
  const additions=a.payouts.filter(r=>!payouts.has(r.id))
  const groupItems=new Set()
  for(const r of additions){
    const line=lines.get(r.item)
    requireValid(line&&line.user&&validMoney(r.amount)&&(!r.method||r.method==='Test'||methods.includes(r.method))&&(!r.date||validDate(r.date)))
    const isTest=!!s.deals.find(x=>x.id===(line.source?.sale||line.sale))?.testPayment
    requireValid(isTest===(r.method==='Test'),422)
    if(isTest)requireValid(r.method==='Test'&&r.mediaId&&/^TEST-.+/.test(r.reference),422)
    if(isTest)r.test=true
    if(r.message!==undefined)requireValid(text(r.message,500),422)
    const legacy=line.source&&!line.source.direct&&r.amount>0
    const group=legacy?line.source.id:null
    requireValid(!groupItems.has(r.item))
    groupItems.add(r.item)
    reserve(r,false,group)
    r.payee=line.user
    r.method??='Manual'
    r.recordedBy=actor.id
    r.date??=businessDate()
    if(r.amount<0)requireValid(text(r.reason,600))
    if(!line.user.startsWith('owner:')&&(!legacy||r.amount<0))notify(db,line.user,(isTest?'TEST · ':'')+(r.message|| (r.amount>0?'Payment recorded':'Recovery recorded')+' · ₹'+Math.abs(r.amount))+' · '+r.reference+' · View payment proof')
  }
  const reserved=new Map()
  for(const r of a.requests){
    const old=requests.get(r.id)
    if(old){
      requests.delete(r.id)
      if(!same(old,r)){
        requireValid(old.status==='Pending'&&['Approved','Rejected','Cancelled'].includes(r.status)&&
          same(r,{...old,status:r.status,...(r.reason?{reason:r.reason}:{})}))
        if(r.status==='Approved')requireValid(additions.some(p=>p.item===r.item&&p.amount===r.amount&&p.request===r.id))
      }
    }else requireValid(r.status==='Pending'&&validMoney(r.amount)&&r.amount>0)
    if(r.status==='Pending'){
      const n=(reserved.get(r.item)||0)+paise(r.amount)
      requireValid(n<=paise(lines.get(r.item)?.available))
      reserved.set(r.item,n)
    }
  }
  requireValid(!requests.size)
}
