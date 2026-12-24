import {pipeline} from '../projectRules.js'
import {paise} from '../financeRules.js'

export const buckets=['Non-assigned projects','Assigned projects','Started projects','Ready for payment','Completed projects','Paid projects','Rejected projects','Negotiating','Interested','Not interested']
const decisions=[7,8,9]
export const projectOrder=[0,1,2,...decisions,3,4,5,6]
// Home groups the decisions without changing the actions or status of a card.
export const homeBucket=k=>decisions.includes(k)?2:k
export const homeOrder=projectOrder.filter(k=>homeBucket(k)===k)
export const labels=['Your total earning','Your pending','Partners pending','Your paid','Partners paid','Your net profit']

export function portfolio(db,personal=false){
 const teams=new Map(db.teams.map(t=>[t.id,t]))
 const reps=new Map(db.partners.map(p=>[p.id,p]))
 const proofs=db.finance?.proofTotals||{}
 return pipeline(db).map(row=>{
  const {lead:l,task,sale,meeting,visit,payment:p,stage}=row
  const team=teams.get(l.team)
  const rep=reps.get(sale?.partner||task?.partner||visit?.partner||l.seller)
  const started=l.saleStarted||task?.status==='In progress'||stage>1
  const waiting=l.awaitingAssignment??(!rep&&!task&&!started&&l.source==='Website')
  const proved=p&&(personal?proofs[p.id+'Partner']>=paise(p.partnerAmount):proofs[p.id+'Distributor']>=paise(p.amount)&&(!p.partnerAmount||proofs[p.id+'Partner']>=paise(p.partnerAmount)))
  const settled=p&&sale?.paidAt&&!p.lockReason&&(personal||p.paid>=p.amount)&&p.partnerPaid>=p.partnerAmount
  const decision=meeting?2:l.status==='Negotiation'?7:stage===4?8:stage===5?9:2
  const purchased=sale?.captured||sale?.ownerRequired&&sale.paidAt
  const bucket=l.rejectedAt?6:purchased?(settled&&proved?5:4):sale?3:started?decision:waiting||stage===0?0:1
  const status=l.rejectedAt?'Rejected':p?.lockReason&&(p.paid||p.partnerPaid)?'Payment under review':purchased?(bucket===5?'Paid':settled?'Proof pending':'Completed'):
    sale?.paidAt?'Manual payment confirmed':stage===6?'Ready for payment':sale?'Awaiting approval':
    meeting?'Meeting scheduled':bucket===7?'Negotiating':stage===5?'Not interested':stage===4?'Interested':stage===3?'Visited':started?'Started':bucket?'Not started yet':'Choose a seller'
  const dates=[l.assignedAt,l.created,l.saleStarted,l.rejectedAt,task?.created,meeting?.date,visit?.created,sale?.created,sale?.paidAt,p?.earnedAt,p?.paidAt,p?.partnerPaidAt].filter(Boolean)
  return {...row,rep,team,bucket,status,dates,settled}
 })
}
export const inPeriod=(rows,period)=>rows.filter(r=>r.dates.some(d=>d.startsWith(period))||!r.dates.length)
export function earnings(rows,period){
 return rows.filter(({payment:p})=>p?.earnedAt?.startsWith(period)&&!p.lockReason&&!p.reversed).map(row=>{
  const p=row.payment
  const own=paise(p.eligible),share=paise(p.partnerEligible),paid=paise(p.paid),partner=paise(p.partnerPaid)
  return {...row,values:[own+share,own-paid,share-partner,paid,partner,own].map(n=>n/100)}
 })
}
export const totals=items=>labels.map((_,i)=>items.reduce((n,x)=>n+paise(x.values[i]),0)/100)
