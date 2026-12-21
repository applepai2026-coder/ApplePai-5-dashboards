import {projectIndex} from './projectIndex.js'
import {ledger} from './model.js'
import {paise} from '../financeRules.js'

export function directoryStats(db){
  const people=new Map(),teams=new Map()
  function stats(map,id){
    if(!map.has(id))map.set(id,{active:0,done:0,waiting:0,paid:0,due:0,issues:0})
    return map.get(id)
  }
  for(const row of projectIndex(db)){
    const {project,sale,lead,developer,team,distributor,partner}=row
    if(developer&&project&&!project.selfDevelopment&&project.status!=='Cancelled'){
      const totals=stats(people,developer.id)
      totals[project.status==='Completed'?'done':project.status==='Submitted'?'waiting':'active']++
      totals.issues+=(project.bugs||[]).filter(b=>!b.fixedAt).length
    }
    if(!team||lead.rejectedAt||lead.adminSeller||sale?.marketing==='admin')continue
    const key=sale?.paidAt?'done':sale?.status==='Approved'?'waiting':'active'
    stats(teams,team.id)[key]++
    if(distributor)stats(people,distributor.id)[key]++
    if(partner&&sale?.marketing!=='distributor')stats(people,partner.id)[key]++
  }
  for(const line of ledger(db)){
    if(!line.user)continue
    const totals=stats(people,line.user)
    totals.paid=(paise(totals.paid)+paise(line.received))/100
    totals.due=(paise(totals.due)+Math.max(0,paise(line.eligible)-paise(line.received)))/100
  }
  return {person:id=>stats(people,id),team:id=>stats(teams,id)}
}

export function messageTargets(people,kind,target){
  return people.filter(u=>u.status==='Active'&&(
    kind==='Broadcast'||(kind==='Role'&&u.role===target)||
    (kind==='Team'&&u.role==='Partner'&&u.team===target)||
    (kind==='Individual'&&u.id===target)
  )).map(u=>u.id)
}

export function teamHasSales(s,id){
  return [...s.deals,...s.payments].some(r=>r.team===id)
}
