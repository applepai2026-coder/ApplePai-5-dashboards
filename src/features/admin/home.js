import { supportStart } from '../ownerRules.js'
import { canDevelop } from '../business.js'
import { pipeline } from '../projectRules.js'
import { late } from '../developer/model.js'
import { active, financial } from './model.js'

export function workQueues({a,s,d}) {
  const rows = pipeline(s)
  const sales = new Map(s.deals.map(s=>[s.id,s]))
  const delivered = p => supportStart(p,sales.get(p.sale))
  const lists = {}
  const group = (name, items, page, status) => {
    lists[name] = items.map(item => ({
      id:item.id, title:item.salon || item.name, detail:status(item), page,
      due:item.due, overdue:!!item.due && late(item)
    }))
  }
  group('New enquiries', a.enquiries.filter(e=>e.status==='New'&&!e.lead),'leads',e=>[e.name,e.locality].filter(Boolean).join(' · '))
  const leads = (name, filter, label) => {
    lists[name] = rows.filter(filter).map(r=>({
      id:r.lead.id,title:r.lead.name,detail:[label(r),r.lead.area].filter(Boolean).join(' · '),
      page:'projects?lead='+encodeURIComponent(r.lead.id)
    }))
  }
  leads('Unassigned',r=>r.stage===0,()=>'Choose a seller')
  leads('Ready for payment',r=>r.stage===6,()=>'Awaiting customer payment')
  const projects = d.projects
  group('Development',projects.filter(p=>active(p)&&p.status!=='Submitted'),'projects',p=>p.status)
  const assigned = new Set(projects.map(p=>p.sale))
  for(const {sale,lead} of rows) if(canDevelop(sale)&&!assigned.has(sale.id))
    lists.Development.push({id:sale.id,title:lead.name,page:'projects',detail:'Assign development'})
  group('Submitted',projects.filter(p=>p.status==='Submitted'),'projects',()=>'Review delivery')
  group('Handover',projects.filter(p=>p.status==='Completed'&&p.customerPaidAt&&!delivered(p)),'projects',()=>'Confirm customer setup')
  group('Overdue',projects.filter(late).sort((a,b)=>a.due.localeCompare(b.due)),'projects',p=>p.status)
  leads('Started',r=>!r.lead.rejectedAt&&!r.sale&&r.stage>0&&(r.stage>1||r.lead.saleStarted||r.task?.status==='In progress'),r=>r.meeting?'Meeting scheduled':r.lead.status)
  group('Delivered',projects.filter(delivered),'projects',()=>'Handed over')
  return lists
}

export function periodStats(db, period) {
  const [year, month] = period.split('-').map(Number)
  const previous = month ? new Date(Date.UTC(year,month-2,1)).toISOString().slice(0,7) : String(year-1)
  const stats = financial(db,period)
  const prior = financial(db,previous)
  const points = Array.from({length:month ? new Date(Date.UTC(year,month,0)).getUTCDate() : 12},(_,i)=>{
    const f = financial(db,period+'-'+String(i+1).padStart(2,'0'))
    return {label:month?String(i+1):'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ')[i],
      values:[f.settled,f.expenses,f.profit]}
  })
  return {stats, points, change:stats.settled-prior.settled}
}
