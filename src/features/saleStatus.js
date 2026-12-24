export function phase(s,project,owner={}){
 if(s.paymentHold)return 'Payment under review'
 if(s.handoverVerified||owner.verified_at)return 'Handover complete'
 if(owner.confirmed_at)return 'Awaiting handover verification'
 if(owner.setup_at)return 'Awaiting owner confirmation'
 if(s.outForSetupAt||owner.visit?.phase==='out')return 'Out for setup'
 if(s.setupScheduledAt||owner.visit)return 'Setup scheduled'
 if(s.setupReadyAt)return 'Ready for setup'
 if(s.paidAt){
  return ({'New assignment':'Developer assigned','In progress':'Under development','Submitted':'Development under review','Completed':'Development ready','Cancelled':'Development cancelled'})[project?.status]||project?.status||'Purchased · Awaiting assignment'
 }
 if(s.captured)return 'Payment awaiting confirmation'
 if(s.planConfirmed)return 'Plan approved · Awaiting payment'
 if(s.planState==='Rejected')return 'Plan rejected'
 if(s.planState==='Requested')return 'Purchase request sent'
 return owner.registered_at?'Owner registered':'Awaiting registration'
}
export function saleKind(s,role,id){
 if(s.referrer)return 'Owners'
 if(s.partner===id||role==='Admin'&&(s.marketing==='admin'||s.partner==='admin'))return 'Self'
 return s.marketing==='distributor'?'Distributors':'Partners'
}
export const balance=(amount,paid)=>Math.max(0,Math.round(((amount||0)-(paid||0))*100)/100)
