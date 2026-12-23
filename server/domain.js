import {canRelease} from '../src/features/ownerPricing.js'
import { isDeepStrictEqual as same } from 'node:util'
import {checkFinance,personalFinance} from './finance.js'
import {paise} from '../src/features/financeRules.js'
import {allocation} from '../src/features/projectRules.js'
import { mobile } from '../src/features/mobile.js'
import { randomUUID } from 'node:crypto'
import { canDevelop, projectLocks, CRM, paid, fullyPaid, reconcile, partnerTransfer, confirmTransfer } from '../src/features/business.js'

import {collections as groups} from '../src/features/businessChanges.js'
export {groups}
export function check(ok,status=422){
  if(!ok) throw Object.assign(new Error('Operation denied'),{status})
}
export function assemble(rows,prefs){
  const db={a:{settings:{company:'ApplePai',approval:'Manual review',currency:'INR',timezone:'Asia/Kolkata',site:'ApplePai',support:'',...prefs.settings},content:[],sessions:[],rules:[CRM]},s:{profile:{}},d:{read:[],profiles:prefs.profiles||{},profile:{}}}
  const buckets=new Map()
  for(const [section,keys] of Object.entries(groups))
    for(const key of keys)buckets.set(key,db[section][key]=[])
  for(const r of rows)buckets.get(r.kind)?.push(r.body)
  return db
}
export function members(db){
  return [...db.a.users,...db.s.partners.map(p=>({...p,role:'Partner'}))]
}
const by=(rows,id)=>rows.find(x=>x.id===id)
export function scope(db,me,prefs){
  const {s,d}=db
  const own=prefs.accounts?.[me.id]||{}
  if(me.role==='Admin')return db
  if(me.role==='Developer')return {...d,
    exampleProjects:prefs.developerExamples?.[me.id],
    adminPhone:mobile(db.a.users.find(u=>u.role==='Admin'&&u.status==='Active'&&mobile(u.phone))?.phone),
    finance:personalFinance(db,me),
    projects:d.projects.filter(p=>p.developer===me.id).map(({setupSeal,handover,owner,phone,email,contact,client,distributor,partner,...p})=>({...p,...projectLocks(by(s.deals,p.sale))})),notices:d.notices.filter(n=>n.developer===me.id),profiles:{[me.id]:d.profiles[me.id]||{}},read:own.read||[],profile:me}
  const partner=me.role==='Partner'
  check(partner||me.role==='Distributor',403)
  const teams=s.teams.filter(t=>partner?t.id===me.team:t.distributor===me.id)
  const teamIds=new Set(teams.map(t=>t.id))
  const assigned=r=>partner?r.partner===me.id:teamIds.has(r.team)
  const leadIds=partner&&new Set([...s.tasks,...s.meetings,...s.deals]
    .filter(t=>assigned(t)&&t.status!=='Cancelled').map(t=>t.lead))
  const leads=s.leads.filter(l=>partner?leadIds.has(l.id):assigned(l))
  const result={profile:{organization:me.name,area:'',...me,...own.profile},teams,leads,partners:s.partners.filter(p=>partner?p.id===me.id:assigned(p)),demoPartner:me.id,reminderRead:own.reminderRead||false}
  for(const key of ['tasks','meetings','visits','deals','payments','history']) result[key]=s[key].filter(assigned)
  if(partner){
    const owner=by(db.a.users,teams[0]?.distributor)
    result.profile={organization:owner?.name||'ApplePai',email:owner?.email||''}
  }
  result.finance=personalFinance(db,me)
  {
    const items=new Set(result.payments.flatMap(p=>partner?[p.id+'Partner']:[p.id+'Partner',p.id+'Distributor']))
    result.finance.proofTotals={}
    for(const transfer of db.a.payouts){
      if(!items.has(transfer.item)||(!transfer.mediaId&&transfer.amount>0))continue
      const totals=result.finance.proofTotals
      totals[transfer.item]=(totals[transfer.item]||0)+paise(transfer.amount)
    }
  }
  // Direct payments have separate bank references. The other recipient only needs the totals.
  result.payments=result.payments.map(row=>{
    if(!row.direct)return row
    const copy={...row}
    for(const key of partner?['reference','fundingReference']:['partnerReference','fundingReference'])delete copy[key]
    return copy
  })
  result.alerts=s.alerts.filter(a=>a.recipient===me.id)
  return result
}
function only(old,row,fields){
  for(const key of new Set([...Object.keys(old),...Object.keys(row)]))
    check(fields.includes(key)||same(old[key],row[key]),403)
}
function developer(old,p){
  check(old&&['New assignment','In progress','Revision requested','Revision required'].includes(old.status))
  only(old,p,['status','steps','events','blockers','assets','feedback','deliveries'])
  check(p.steps.length===old.steps.length)
  p.steps.forEach((step,i)=>only(old.steps[i],step,['done','evidence']))
  check(p.blockers.length>=old.blockers.length)
  old.blockers.forEach((b,i)=>{
    const next=p.blockers[p.blockers.length-old.blockers.length+i]
    only(b,next,b.feedback?['closed']:[])
  })
  for(const b of p.blockers.slice(0,p.blockers.length-old.blockers.length))check(!b.feedback&&!b.closed)
  if(old.status==='New assignment')check(p.status==='In progress')
  else if(p.status!==old.status)check(p.status==='Submitted'&&p.steps.length&&p.steps.every(s=>s.done)&&p.blockers.every(b=>b.closed)&&p.deliveries.length===old.deliveries.length+1)
  if(p.status==='Submitted')check(same(p.deliveries.slice(1),old.deliveries),409)
  if(p.status!=='Submitted')only(old,p,Object.keys(p).filter(k=>!['feedback','deliveries'].includes(k)))
}
function authorize(key,old,r,me,view,next){
  const partner=me.role==='Partner'
  if(me.role==='Developer'){
    check(key==='projects',403)
    return developer(old,r)
  }
  if(key==='alerts'){
    if(old)only(old,r,['read'])
    else r.recipient=partner?by(view.teams,me.team)?.distributor:me.id
    return
  }
  if(key==='history'){
    check(!old)
    if(partner)check(r.partner===me.id)
    else check(by(view.teams,r.team)||r.record===r.team||by(next.teams,r.record))
    return
  }
  if(key==='payments'){
    check(old&&!old.lockReason)
    const expected=partner?confirmTransfer(old,r.partnerPaidAt):partnerTransfer(old,r.transfer.reference,r.transfer.date)
    check(same(expected,r))
    return
  }
  if(!partner&&key==='teams'){r.distributor=me.id;return}
  if(key==='partners'){
    if(partner){check(old&&r.id===me.id);only(old,r,['name','reminders','area','goal']);return}
    check(by(view.teams,r.team))
    if(!old){
      check(['Active','Pending'].includes(r.status)&&r.email&&!r.notices)
      if(r.status==='Active'){
        check(me.role==='Distributor'&&mobile(r.phone)&&typeof r.name==='string'&&r.name.trim())
        only({},r,['name','email','phone','team','id','created','status','role'])
      }
      r.role='Partner'
    }
    else {
      only(old,r,['name','area','team','status','target','territory'])
      check(old.status===r.status||(old.status==='Active'&&r.status==='Inactive'))
      if(old.team!==r.team||old.status!==r.status)check(!view.tasks.some(t=>t.partner===r.id&&['Assigned','Accepted','In progress'].includes(t.status)))
    }
    return
  }
  if(key==='leads'){
    if(partner){check(old);only(old,r,['branches','status'])}
    else {
      check(by(view.teams,r.team))
      const editable=['name','owner','phone','area','address','city','locations','map','branches','source','status','notes']
      only(old||{},r,old?editable:['id','created','team',...editable])
      if(old&&old.status!==r.status)check(!view.tasks.some(t=>t.lead===r.id&&t.status!=='Cancelled'),403)
      check(old?.adminSeller===r.adminSeller&&old?.seller===r.seller&&(!old||old.team===r.team))
    }
    return
  }
  check(by(view.leads,r.lead)?.team===r.team&&by(view.partners,r.partner)?.team===r.team)
  if(partner)check(r.partner===me.id)
  if(['tasks','meetings','visits','deals'].includes(key))check(!by(view.leads,r.lead)?.rejectedAt,409)
  if(key==='tasks'){
    if(!partner&&r.status!=='Cancelled')check(by(view.partners,r.partner)?.status==='Active')
    if(partner){
      check(old);only(old,r,['status'])
      check(({Assigned:'Accepted',Accepted:'In progress','In progress':'Completed'})[old.status]===r.status)
      if(r.status==='Completed')check(next.visits.some(v=>v.task===r.id&&v.lead===r.lead))
    }else check((!old||['Assigned','Accepted','In progress'].includes(old.status))&&['Assigned','Cancelled',old?.status].includes(r.status))
  }else if(key==='visits')check(partner&&!old&&by(next.tasks,r.task)?.status==='Completed'&&by(view.tasks,r.task)?.status==='In progress')
  else if(key==='meetings')check(['Proposed','Confirmed','Held','No show','Cancelled'].includes(r.status))
  else if(key==='deals')check(!old&&r.status==='Pending'&&!r.paidAt&&!r.captured&&r.approvedTotal===undefined&&!r.ownerRequired&&!r.planConfirmed&&!r.handoverVerified&&!r.marketing&&['basePrice','referrer','upstream','upstreamRole','planState','requestKey','setupReadyAt','setupScheduledAt','outForSetupAt'].every(k=>r[k]===undefined)&&r.price===CRM.price)
  else check(false,403)
}
function finances(before,db){
  const {a,s,d}=db
  for(const k of ['receipts','payouts','invoices'])for(const old of before.a[k]){
    const r=by(a[k],old.id)
    check(r)
    if(k==='receipts')only(old,r,old.status==='Pending'?['status','reason','verifiedAt','verified']:[])
    if(k==='payouts')check(same(old,r))
    if(k==='invoices'){
      only(old,r,['paidAt'])
      if(old.paidAt&&fullyPaid(a,r))check(old.paidAt===r.paidAt,409)
    }
  }
  for(const old of before.s.payments)check(by(s.payments,old.id))
  for(const old of before.d.projects)check(by(d.projects,old.id))
  for(const r of a.receipts)check(by(a.invoices,r.invoice)&&r.reference?.trim()&&Number.isFinite(r.amount)&&r.amount!==0&&(by(before.a.receipts,r.id)||r.status==='Pending'))
  const sold=new Set()
  const projects=new Set()
  for(const sale of s.deals){
    const old=by(before.s.deals,sale.id)
    check(sale.captured===old?.captured)
    for(const key of ['approvedTotal','ownerRequired','planConfirmed','handoverVerified','basePrice','referrer','upstream','upstreamRole','planState','requestKey','setupReadyAt','setupScheduledAt','outForSetupAt'])check(sale[key]===old?.[key],403)
    if(sale.ownerRequired&&!sale.planConfirmed)check(!sale.paidAt&&!a.receipts.some(r=>r.invoice===sale.id&&r.amount>0),409)
    if(sale.status==='Approved'){
      check(!sold.has(sale.lead))
      sold.add(sale.lead)
      if(old?.status==='Approved')only(old,sale,['paidAt'])
    }
    check(sale.price===(sale.basePrice??CRM.price))
    if(sale.status==='Approved')check(by(a.invoices,sale.id)&&s.payments.some(p=>p.sale===sale.id))
  }
  for(const inv of a.invoices){
    check(by(s.deals,inv.id)?.status==='Approved'&&inv.amount===(by(s.deals,inv.id).approvedTotal??CRM.price)&&paid(a,inv.id)>=0&&paid(a,inv.id)<=inv.amount)
    if(inv.paidAt&&!by(before.a.invoices,inv.id)?.paidAt)
      check(fullyPaid(before.a,by(before.a.invoices,inv.id))&&fullyPaid(a,inv)&&!a.receipts.some(r=>r.invoice===inv.id&&r.status==='Pending'&&r.amount<0))
  }
  reconcile(db)
  const ledger=new Map()
  const allocated=new Set()
  for(const p of s.payments){
    check(!allocated.has(p.sale),409)
    allocated.add(p.sale)
    const sale=by(s.deals,p.sale)
    check(sale?.status==='Approved'&&sale.partner===p.partner&&sale.team===p.team&&sale.lead===p.lead&&p.amount===allocation(sale).amount&&p.partnerAmount===allocation(sale).partnerAmount)
    const old=by(before.s.payments,p.id)
    if(old)check(!!p.direct===!!old.direct&&p.sale===old.sale&&p.partner===old.partner&&p.team===old.team)
    check((p.direct?p.partnerPaid===p.partnerFunded:p.partnerPaid===(old?.partnerPaid||0))&&p.partnerPaid<=p.partnerFunded&&same(p.transfer,old?.transfer))
    ledger.set(p.id+'Distributor',[p.paid,p.amount,!p.lockReason&&old?.earnedAt])
    ledger.set(p.id+'Partner',[p.partnerFunded,p.partnerAmount,!p.lockReason&&old?.earnedAt])
  }
  for(const p of d.projects){
    const old=by(before.d.projects,p.id)
    check(!projects.has(p.sale))
    projects.add(p.sale)
    const changedOwner=!old||p.developer!==old.developer
    if(old)check(old.sale===p.sale&&(changedOwner||!!old.selfDevelopment===!!p.selfDevelopment),409)
    if(changedOwner || (old.status!==p.status && p.status!=='Cancelled')){
      check(canDevelop(by(s.deals,p.sale)),409)
    }
    if(changedOwner){
      const owner=by(a.users,p.developer)
      check(owner?.status==='Active'&&owner.role===(p.selfDevelopment?'Admin':'Developer'),409)
      check(p.status==='New assignment'&&!p.handover&&!old?.handover&&old?.status!=='Cancelled',409)
    }else if(old.status!==p.status){
      const revision=['Revision required','Revision requested'].includes(old.status)
      const selfStart=p.selfDevelopment&&old.status==='New assignment'&&p.status==='In progress'
      const selfSubmit=p.selfDevelopment&&(old.status==='In progress'||revision)&&p.status==='Submitted'
        &&p.steps?.length&&p.steps.every(step=>step.done)&&p.blockers.every(b=>b.closed)
        &&p.deliveries.length===old.deliveries.length+1&&same(p.deliveries.slice(1),old.deliveries)
      const review=old.status==='Submitted'&&(p.status==='Completed'||p.status==='Revision requested'&&p.feedback?.trim())
      check(selfStart||selfSubmit||review||p.status==='Cancelled'&&old.status!=='Completed',409)
    }
    if(old?.status==='Completed')check(p.status==='Completed'&&old.developer===p.developer&&old.fee===p.fee)
    if(p.handover&&!old?.handover)check(!p.handover.confirmedDate&&old?.status==='Completed'&&p.customerPaidAt&&p.handover.links?.length===4,409)
    if(old?.handover)check(same(p.handover,old.handover))
    check(p.fee===(p.selfDevelopment?0:CRM.developer)&&(!p.selfDevelopment||a.users.some(u=>u.id===p.developer&&u.role==='Admin'))&&by(s.deals,p.sale)?.status==='Approved')
    if(p.status==='Completed')check(['Submitted','Completed'].includes(old?.status))
    else check(!['Received','Eligible','Approved'].includes(p.payment))
    ledger.set(p.id,[p.payment==='Received'?p.fee:p.partial||0,p.fee,canRelease(by(s.deals,p.sale))&&p.status==='Completed'&&old?.status==='Completed'])
  }
  for(const r of a.payouts){
    check(ledger.has(r.item)&&Number.isFinite(r.amount))
    if(!by(before.a.payouts,r.id)&&r.amount>0){
      const allocation=s.payments.find(x=>[x.id+'Partner',x.id+'Distributor'].includes(r.item))
      if(allocation?.direct)check(!a.payouts.some(x=>x.id!==r.id&&x.reference===r.reference))
      check(!before.a.payouts.some(x=>x.reference===r.reference))
      check(ledger.get(r.item)[2]&&r.reference?.trim())
    }
  }
  for(const [id,[total,max]] of ledger)check(total>=0&&total<=max&&paise(total)===a.payouts.filter(r=>r.item===id).reduce((n,r)=>n+paise(r.amount),0))
}
export function merge(db,me,prefs,input){
  const view=scope(db,me,prefs)
  const next=structuredClone(db)
  prefs.accounts??={}
  const admin=me.role==='Admin'
  const dev=me.role==='Developer'
  const section=dev?'d':'s'
  if(admin){
    // Bug reports and resolutions can only change through the audited bug command.
    const history=new Map(db.d.projects.filter(p=>p.bugs?.length).map(p=>[p.id,p.bugs]))
    for(const p of input.d.projects){
      check(same(history.get(p.id)??[],p.bugs??[]),403)
      history.delete(p.id)
    }
    check(!history.size,403)
    prefs.settings=input.a.settings
  }
  else if(dev){
    next.d.profiles[me.id]=input.profiles[me.id]
    prefs.profiles=next.d.profiles
    prefs.accounts[me.id]={read:input.read}
  }else prefs.accounts[me.id]={profile:input.profile,reminderRead:input.reminderRead}
  for(const [group,keys] of Object.entries(groups)){
    if(!admin&&section!==group)continue
    for(const key of keys){
      const rows=admin?input[group][key]:input[key]
      const visible=admin?db[group][key]:view[key]
      const known=new Map(visible.map(row=>[row.id,row]))
      const ids=new Set()
      const changes=[]
      for(const row of rows){
        if(!row.id&&['alerts','notices','logs'].includes(key))row.id=randomUUID()
        check(typeof row.id==='string'&&row.id.length>0&&!Object.hasOwn(Object.prototype,row.id)&&!ids.has(row.id))
        ids.add(row.id)
        const old=known.get(row.id)
        if(same(old,row))continue
        check(old||!by(db[group][key],row.id),403)
        if(dev && key==='projects' && old?.status!==row.status)
          check(canDevelop(by(db.s.deals,old?.sale)),409)
        if(!admin)authorize(key,old,row,me,view,input)
        changes.push(dev&&key==='projects'?{...by(db.d.projects,row.id),...row}:row)
      }
      if(admin)next[group][key]=rows
      else {
        const updated=new Set(changes.map(r=>r.id))
        next[group][key]=[...changes,...db[group][key].filter(r=>!updated.has(r.id))]
      }
    }
  }
  for(const project of next.d.projects)check(Array.isArray(project.credentials)&&!project.credentials.length)
  const users=members(next)
  const phones=users.filter(u=>u.phone).map(u=>mobile(u.phone))
  check(phones.every(Boolean)&&new Set(phones).size===phones.length)
  check(new Set(users.map(u=>u.id)).size===users.length&&users.every(u=>u.email?.trim()))
  check(users.some(u=>u.role==='Admin'&&u.status==='Active'))
  if(admin){
    check(next.a.users.some(u=>u.id==='admin'&&u.role==='Admin'))
    finances(db,next)
    checkFinance(db,next,me)
  }
  else reconcile(next)
  return next
}
