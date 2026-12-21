import {check,scope,merge,members} from './domain.js'
import {projectAction,bugAction} from './projects.js'
import {applyChanges} from './changes.js'

// Practice uses the same role checks, without live project, payment or identity writes.
export function practiceAction(state,me,body){
  const {db,prefs}=state
  const actor=members(db).find(u=>u.id===me.id&&u.role===me.role&&u.status==='Active')
  check(actor&&['Distributor','Partner','Developer'].includes(actor.role),403)
  if(body.op==='project')projectAction(db,actor,body,prefs)
  else if(body.op==='bug')bugAction(db,actor,body)
  else if(body.op==='save'){
    const next=applyChanges(actor.role,scope(db,actor,prefs),body.changes)
    state.db=merge(db,actor,prefs,next)
  }else check(body.op==='load',403)
  return scope(state.db,actor,prefs)
}
