import { pipeline, businessDate } from '../projectRules.js'
import { late } from '../developer/model.js'

export const sections = {
  Sales: ['New enquiries','Non-assigned','Assigned','Started','Meetings','Visited','Negotiating','Interested','Not interested','Awaiting approval','Ready for payment','Customer paid'],
  Development: ['Unassigned','New assignment','In progress','Submitted','Revision requested','Completed','Overdue','Blocked'],
  Delivered: ['Awaiting handover','Handed over','Under support','Support expired'],
  Rejected: ['Rejected sales','Rejected conversions','Cancelled development','Closed enquiries']
}

export function salesStatus({lead,sale,task,meeting,visit,enquiry}) {
  if (enquiry) return enquiry.status==='Closed'?'Closed enquiries':'New enquiries'
  if (lead.rejectedAt) return 'Rejected sales'
  if (sale?.status==='Rejected') return 'Rejected conversions'
  if (sale?.paidAt) return 'Customer paid'
  if (sale) return sale.status==='Approved'?'Ready for payment':'Awaiting approval'
  if (meeting) return 'Meetings'
  if (lead.status==='Negotiation') return 'Negotiating'
  if (['Interested','Not interested'].includes(lead.status)) return lead.status
  if (visit || ['Visited','Contacted'].includes(lead.status)) return 'Visited'
  if (lead.saleStarted || task?.status==='In progress') return 'Started'
  return lead.team || lead.seller || task ? 'Assigned':'Non-assigned'
}

function index(rows,field='id') {
  return new Map(rows.map(r=>[r[field],r]))
}

export function supportEnd(date){
  const d=new Date(date.slice(0,10)+'T00:00:00Z')
  const lastDay=new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+2,0)).getUTCDate()
  d.setUTCMonth(d.getUTCMonth()+1,Math.min(d.getUTCDate(),lastDay))
  return d.toISOString().slice(0,10)
}

import {supportStart} from '../ownerRules.js'
import {canDevelop} from '../business.js'

export function projectIndex({a,s,d},today=businessDate()){
  const teams=index(s.teams), users=index(a.users), reps=index(s.partners)
  const projects=index(d.projects,'sale'), leads=index(s.leads)
  const rows=[]
  function add(row,key){
    const {lead,sale,task,visit,project:p,enquiry}=row
    const team=teams.get(sale?.team||lead.team)
    const distributor=users.get(team?.distributor)
    const partner=reps.get(sale?.partner||task?.partner||lead.seller||visit?.partner)
    const developer=users.get(p?.developer)
    const status=salesStatus(row)
    const groups={}
    if(sections.Rejected.includes(status)) groups.Rejected=[status]
    else if(!row.standalone) groups.Sales=[status]
    if(p?.status==='Cancelled') groups.Rejected=['Cancelled development']
    else if(p){
      groups.Development=[p.status]
      if(late(p)) groups.Development.push('Overdue')
      if(p.blockers?.some(b=>!b.closed)) groups.Development.push('Blocked')
      const start=supportStart(p,sale)
      if(start) groups.Delivered=['Handed over',today<supportEnd(start)?'Under support':'Support expired']
      else if(p.status==='Completed'&&p.customerPaidAt) groups.Delivered=['Awaiting handover']
    }else if(canDevelop(sale)) groups.Development=['Unassigned']
    const dates=[enquiry?.created,lead.created,lead.assignedAt,lead.saleStarted,lead.rejectedAt,row.meeting?.date,visit?.created,sale?.created,sale?.paidAt,p?.assignedAt,p?.handover?.date,p?.deliveries?.[0]?.date,p?.events?.[0]?.date].filter(Boolean)
    rows.push({...row,id:key,team,distributor,partner,developer,status,groups,dates,
      self:!!(lead.adminSeller||sale?.marketing==='admin'||p?.selfDevelopment)})
  }
  for(const e of a.enquiries) if(!e.lead&&['New','Closed'].includes(e.status))
    add({enquiry:e,lead:{id:e.id,name:e.salon,owner:e.name,phone:e.phone,area:e.locality,notes:e.message,branches:e.branches,source:'Website'}},'web-'+e.id)
  for(const r of pipeline(s)) add({...r,project:r.sale&&projects.get(r.sale.id)},'lead-'+r.lead.id)
  for(const sale of s.deals) if(sale.status==='Rejected'&&leads.has(sale.lead)&&!leads.get(sale.lead).rejectedAt)
    add({sale,lead:leads.get(sale.lead)},'rejected-'+sale.id)
  const linked=new Set(rows.map(r=>r.project?.id))
  for(const project of d.projects) if(!linked.has(project.id))
    add({project,standalone:true,lead:{name:project.name,area:project.city}},'dev-'+project.id)
  return rows
}

export function matchesProject(r,f){
  const {lead:l,distributor,partner,developer,project}=r
  return (!f.q||[l.name,l.owner,l.phone,l.city,l.area,project?.name,project?.id,partner?.name,distributor?.name,developer?.name].join(' ').toLowerCase().includes(f.q.trim().toLowerCase()))
    && (!f.team||r.team?.id===f.team)
    && (!f.distributor||distributor?.id===f.distributor)
    && (!f.partner||partner?.id===f.partner)
    && (!f.developer||developer?.id===f.developer)
    && (!f.self||r.self)
    && (!f.date||r.dates.some(d=>d.startsWith(f.date)))
}

export function activity(db,r){
  const {lead,sale,project:p,enquiry}=r
  const log=[]
  function event(date,text){if(date)log.push({date:date.slice(0,10),text})}
  const related=item=>lead.id&&item.lead===lead.id
  event(enquiry?.created||db.a.enquiries.find(related)?.created,'Enquiry received')
  event(lead.created,'Salon added')
  event(lead.assignedAt,'Marketing assigned')
  event(lead.saleStarted,'Sale started')
  for(const m of db.s.meetings.filter(related))event(m.date,'Meeting · '+m.time+' · '+(m.outcome||m.status))
  for(const v of db.s.visits.filter(related))event(v.created,'Visit · '+(v.interest||v.outcome))
  for(const h of lead.salesHistory||[])event(h.date,h.text)
  event(lead.rejectedAt,'Rejected · '+lead.rejection)
  event(sale?.created,'Conversion · '+sale?.status)
  if(sale)for(const receipt of db.a.receipts.filter(x=>x.invoice===sale.id))event(receipt.date,'Receipt · '+receipt.status)
  event(sale?.paidAt,'Customer payment confirmed')
  event(p?.assignedAt,'Development assigned')
  for(const e of [...(p?.events||[])].reverse())event(e.date,e.text)
  for(const d of p?.deliveries||[])event(d.date,'Delivery submitted')
  event(p?.handover?.date,sale?.ownerRequired?'Dashboard links ready':'Customer handover')
  return log.sort((a,b)=>a.date.localeCompare(b.date))
}
