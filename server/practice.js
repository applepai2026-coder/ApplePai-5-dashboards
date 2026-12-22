import {check,scope,merge,members} from './domain.js'
import {projectAction,bugAction} from './projects.js'
import {applyChanges} from './changes.js'

// Practice uses the same role checks, without live project, payment or identity writes.
export function practiceAction(state,me,body){
  const {db,prefs}=state
  const actor=members(db).find(u=>u.id===me.id&&u.role===me.role&&u.status==='Active')
  check(actor&&['Distributor','Partner','Developer'].includes(actor.role),403)
  // Older practice assignments were seeded without their customer payment.
  for (const project of db.d.projects) {
    if (project.sale || !project.id.startsWith('TEST-WORK-')) continue
    project.sale = project.id
    const paidAt = project.assignedAt
    db.s.deals.push({id:project.id, status:'Approved', price:60000, paidAt})
    db.a.invoices.push({id:project.id, amount:60000, paidAt})
    db.a.receipts.push({id:project.id, invoice:project.id, status:'Verified', amount:60000, date:paidAt})
  }
  if(body.op==='project')projectAction(db,actor,body,prefs)
  else if(body.op==='bug')bugAction(db,actor,body)
  else if(body.op==='save'){
    const next=applyChanges(actor.role,scope(db,actor,prefs),body.changes)
    state.db=merge(db,actor,prefs,next)
  }else check(body.op==='load',403)
  return scope(state.db,actor,prefs)
}
