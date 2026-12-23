import {designFor} from './siteDesigns.js'
import {ranges,validPlan} from './ownerRules.js'
export const basePrice=branches=>[38000,60000,70000][ranges.indexOf(branches)]
export const defaults={domain:[800,1200,3000],large:20000}
export const moneyIN=n=>n==null?'Quote required':'₹'+n.toLocaleString('en-IN')
const price=n=>Number.isSafeInteger(n)&&n>=0&&n<=1000000
export function validRates(r){
 return Array.isArray(r?.domain)&&r.domain.length===3&&r.domain.every(price)&&price(r.large)
}
export function quote(p,r){
 if(!validPlan(p)||ranges.indexOf(p.branches)>2||!validRates(r))return null
 const design=designFor(p.designCode)
 if(!design)return null
 const domain=r.domain[p.years-1],database=[0,0,r.large][ranges.indexOf(p.branches)]
 const base=basePrice(p.branches)
 return {base,years:p.years,branches:p.branches,domain,database,designCode:design.code,designFee:design.fee,total:base+domain+database+design.fee}
}
export function deliveryStep(d){
 return d.confirmed?5:d.setup||(d.visit&&d.visit.phase!=='scheduled')?4:d.setupReadyAt||d.visit?3:d.status==='Completed'?2:['In progress','Submitted','Revision requested','Revision required'].includes(d.status)?1:d.paid?0:-1
}
export const steps=['Payment paid','Under development','Development ready','Ready for setup','Out for setup','Handover successful']
export function canRelease(sale){
 return !sale?.paymentHold && (!sale?.ownerRequired || !!(sale.paidAt && sale.handoverVerified))
}
