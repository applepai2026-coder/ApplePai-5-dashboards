export const ranges=['Single branch','2–5 branches','6–10 branches','11–15 branches']
export const validPlan=p=>ranges.includes(p?.branches)&&[1,2,3].includes(p.years)
export const validPassword=p=>typeof p==='string'&&p.length>=8&&p.length<=128&&/[A-Za-z]/.test(p)&&/\d/.test(p)&&/[^\w\s]|_/.test(p)
export function supportStart(project, sale) {
 const links=project?.handover
 return sale?.ownerRequired ? links?.confirmedDate : links?.date
}
export function supportUntil(date){
 const d=new Date(date.slice(0,10)+'T00:00:00Z')
 const lastDay=new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+2,0)).getUTCDate()
 d.setUTCMonth(d.getUTCMonth()+1,Math.min(d.getUTCDate(),lastDay))
 return d.toISOString().slice(0,10)
}
export function allowedStep(row,action,actor,sale,delivered){
 if(!row?.owner_id||sale?.status!=='Approved'||sale.paymentHold)return false
 if(action==='approve')return actor.role==='Admin'&&validPlan(row.plan)&&!row.approved_at&&!sale.paidAt
 if(!sale.paidAt||!delivered||!row.approved_at)return false
 if(action==='setup')return actor.id===row.seller&&!row.setup_at
 if(action==='confirm')return actor.role==='Owner'&&actor.id===row.owner_id&&!!row.setup_at&&!row.confirmed_at
 return action==='verify'&&actor.role==='Admin'&&!!row.confirmed_at&&!row.verified_at
}
