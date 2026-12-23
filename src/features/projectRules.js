import {CRM,successful} from './business.js'
export const stages=['Non-Assigned','Assigned','Meeting scheduled','Visited','Interested','Not-interested','Ready for Payment','Paid']
export function allocation(sale){
  const single=sale.basePrice===38000
  const amount=single?2000:CRM.distributor,partnerAmount=single?4000:CRM.partner
  if(sale.referrer)return {amount:sale.upstream?amount:0,partnerAmount}
  if(sale.marketing==='admin')return {amount:0,partnerAmount:0}
  if(sale.marketing==='distributor')return {amount:amount+partnerAmount,partnerAmount:0}
  return {amount,partnerAmount}
}
export function pipeline(s){
  const indexed=(rows,filter=()=>true)=>{
    const map=new Map()
    for(const row of rows)if(filter(row)&&!map.has(row.lead))map.set(row.lead,row)
    return map
  }
  const deals=indexed(s.deals,x=>x.status!=='Rejected')
  const tasks=indexed(s.tasks,x=>!['Completed','Cancelled'].includes(x.status))
  const meetings=indexed(s.meetings,x=>['Proposed','Confirmed','Scheduled'].includes(x.status))
  const visits=indexed(s.visits)
  const payments=indexed(s.payments)
  return s.leads.map(lead=>{
    const id=lead.id,sale=deals.get(id),task=tasks.get(id),meeting=meetings.get(id),visit=visits.get(id)
    const stage=lead.rejectedAt?5:sale&&successful(sale)?7:sale?.status==='Approved'?6:
      lead.status==='Not interested'?5:sale||['Interested','Negotiation'].includes(lead.status)?4:
      meeting?2:visit||['Contacted','Visited'].includes(lead.status)?3:lead.team||lead.adminSeller||task?1:0
    return {lead,sale,stage,task,meeting,visit,payment:payments.get(id)}
  })
}
export function distributorAmounts(rows){
  const eligible=rows.filter(row=>!row.lockReason&&!row.reversed&&row.earnedAt)
  const own=eligible.reduce((n,r)=>n+r.eligible,0)
  const paid=eligible.reduce((n,r)=>n+r.partnerPaid,0)
  const share=eligible.reduce((n,r)=>n+r.partnerEligible,0)
  return [own+share,share-paid,paid,own]
}
export function businessDate(date=new Date()){
  return new Date(+date+19800000).toISOString().slice(0,10)
}
export function plusWorkdays(date,n=3){
  const d=new Date(date+'T00:00:00Z')
  while(n){d.setUTCDate(d.getUTCDate()+1);if(d.getUTCDay()%6)n--}
  return d.toISOString().slice(0,10)
}
