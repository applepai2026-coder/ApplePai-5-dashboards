import {randomUUID} from 'node:crypto'
import {check,scope,members} from './domain.js'
import {CRM} from '../src/features/business.js'
import {businessDate,plusWorkdays} from '../src/features/projectRules.js'
import {mobile} from '../src/features/mobile.js'

const by=(rows,id)=>rows.find(x=>x.id===id)
function field(v,max=140){
  check(typeof v==='string'&&v.trim()&&v.length<=max)
  return v.trim()
}
export function projectAction(db,me,body,prefs){
  const {a,s}=db,admin=me.role==='Admin',dist=me.role==='Distributor'
  const today=businessDate(),{action,id}=body
  const partner=me.role==='Partner'
  check(admin||dist||(partner&&['start','meeting','stage','quote','reject'].includes(action)),403)
  const view=scope(db,me,prefs)
  const visible=admin?s:view
  let lead=by(visible.leads,id)
  if(action==='create'){
    const phone=mobile(body.phone)
    check(phone&&!s.leads.some(l=>mobile(l.phone)===phone),409)
    lead={city:body.city?field(body.city):'',map:body.map?field(body.map,500):'',id:randomUUID(),name:field(body.name),owner:field(body.owner),area:field(body.area),phone,
      branches:Number(body.branches),source:'Field visit',status:'New',created:today}
    check(Number.isInteger(lead.branches)&&lead.branches>0&&lead.branches<=9999)
    if(lead.map)check(/^https:\/\/(?:maps\.app\.goo\.gl|(?:www\.|maps\.)?google\.com|goo\.gl)\//i.test(lead.map))
    s.leads.unshift(lead)
  }else if(action==='convert'){
    check(admin,403)
    const r=by(a.enquiries,id)
    check(r?.status==='New'&&!r.lead,409)
    check(!s.leads.some(l=>mobile(r.phone)&&mobile(l.phone)===mobile(r.phone)),409)
    lead={id:randomUUID(),name:r.salon,owner:r.name,phone:mobile(r.phone.replace(/^0/,''))||r.phone,branches:Number(r.branches)||1,area:r.locality,
      notes:r.message||'',source:'Website',status:'New',created:today}
    s.leads.unshift(lead)
    r.lead=lead.id
    r.status='Converted'
  }
  check(lead,403)
  const ownAdminSale=admin&&lead.seller===me.id&&lead.adminSeller===me.id&&!lead.team
  if(action==='reopen'){
    check(ownAdminSale,403)
    check(lead.rejectedAt&&!s.deals.some(d=>d.lead===id)&&!s.tasks.some(t=>t.lead===id),409)
    lead.salesHistory=[...(lead.salesHistory||[]),
      {date:lead.rejectedAt,text:'Rejected · '+lead.rejection},
      {date:today,text:'Reopened · '+field(body.reason,600)}]
    delete lead.rejectedAt
    delete lead.rejection
    return
  }
  check(!lead.rejectedAt,409)
  const active=s.tasks.find(t=>t.lead===lead.id&&!['Completed','Cancelled'].includes(t.status))
  const meeting=s.meetings.find(r=>r.lead===lead.id&&(body.meetingId===undefined||r.id===body.meetingId)&&['Proposed','Confirmed','Scheduled'].includes(r.status))
  const visit=s.visits.find(r=>r.lead===lead.id)
  const deal=s.deals.find(r=>r.lead===lead.id&&r.status!=='Rejected')
  const outcome=body.meetingId!==undefined
  if(outcome){
    check(partner&&meeting&&meeting.partner===me.id&&meeting.team===me.team&&lead.team===me.team,403)
    check(!deal&&(action==='reject'||action==='stage'&&['Interested','Not interested','Negotiation'].includes(body.status)),409)
  }
  if(action==='reject'){
    const rep=active?.partner||deal?.partner||lead.seller
    check(admin?ownAdminSale&&!active&&(!deal||deal.marketing==='admin'):partner?rep===me.id&&lead.team===me.team:dist&&!active&&lead.seller===me.id&&(!deal||deal.marketing==='distributor'),403)
    check(!deal||(!deal.paidAt&&!deal.captured&&!a.receipts.some(r=>r.invoice===deal.id)&&!db.d.projects.some(r=>r.sale===deal.id)),409)
    check(lead.saleStarted||visit||meeting||active?.status==='In progress'||deal,409)
    lead.rejectedAt=today
    lead.rejection=field(body.reason,600)
    if(active)active.status='Completed'
    for(const m of s.meetings)if(m.lead===lead.id&&['Confirmed','Proposed','Scheduled'].includes(m.status))Object.assign(m,{status:'Cancelled',outcome:'Rejected'})
    if(deal){
      if(deal.status==='Approved'){
        const allocation=s.payments.find(r=>r.sale===deal.id)
        check(allocation&&!allocation.paid&&!allocation.partnerFunded&&!a.payouts.some(t=>t.item===allocation.id+'Partner'||t.item===allocation.id+'Distributor'),409)
        deal.voidedAt=today
        a.invoices=a.invoices.filter(i=>i.id!==deal.id)
        s.payments=s.payments.filter(i=>i.sale!==deal.id)
      }
      deal.status='Rejected'
      deal.reason=lead.rejection
    }
    return
  }
  check(!deal,409)
  if(['create','assign','convert'].includes(action)){
    check(!active&&!s.visits.some(r=>r.lead===lead.id)&&!s.meetings.some(r=>r.lead===lead.id&&r.status!=='Cancelled'),409)
    lead.assignedAt=today
    delete lead.saleStarted
    lead.awaitingAssignment=admin&&body.seller!=='self'||dist&&body.seller==='unassigned'
    if(admin&&body.seller==='self'){
      lead.team=null
      lead.adminSeller=me.id
      lead.seller=me.id
      return
    }
    let team=by(visible.teams,body.team)
    const owner=admin?body.seller:me.id
    check(a.users.some(u=>u.id===owner&&u.role==='Distributor'&&u.status==='Active'),403)
    if(admin||!team&&['self','unassigned'].includes(body.seller)){
      team=s.teams.find(t=>t.distributor===owner)
      if(!team){team={id:randomUUID(),distributor:owner,name:'Direct sales',area:lead.area||'Local',created:today};s.teams.unshift(team)}
    }
    check(team?.distributor===owner,403)
    lead.team=team.id
    delete lead.adminSeller
    lead.seller=owner
    if(dist&&!['self','unassigned'].includes(body.seller)){
      const rep=by(s.partners,body.seller)
      check(rep&&rep.status==='Active'&&rep.team===team.id,403)
      lead.seller=rep.id
      const date=field(body.date,10)
      check(/^\d{4}-\d{2}-\d{2}$/.test(date)&&date>=today&&Number.isFinite(Date.parse(date))&&new Date(date).toISOString().slice(0,10)===date)
      s.tasks.unshift({id:randomUUID(),lead:lead.id,team:team.id,partner:rep.id,priority:'Normal',
        status:'Assigned',created:today,date,notes:'Visit '+lead.name+' and present ApplePai Salon CRM.'})
      s.alerts.unshift({id:randomUUID(),recipient:rep.id,page:'Projects',text:lead.name+' · Assigned to you'})
    }
    s.alerts.unshift({id:randomUUID(),recipient:owner,page:'Projects',text:lead.name+' · Project assigned'})
    return
  }
  if(partner){
    const assignment=active||s.tasks.find(t=>t.lead===lead.id&&t.status==='Completed')
    check(assignment?.partner===me.id&&assignment.team===me.team&&lead.team===me.team,403)
    check(!meeting||meeting.partner===me.id,403)
    if(!active&&!outcome)check(visit?.partner===me.id,403)
  }else check(!active&&lead.seller===me.id,403)
  if(action==='start'){
    check(!dist||!lead.awaitingAssignment,409)
    check(partner?['Accepted','Assigned'].includes(active?.status):!meeting&&!visit&&!lead.saleStarted,409)
    if(active)active.status='In progress'
    lead.awaitingAssignment=false
    lead.saleStarted=today
    return
  }
  if(partner&&active&&!outcome)check(active.status==='In progress',409)
  if(dist&&lead.awaitingAssignment)check(false,409)
  if(action==='meeting'){
    const date=field(body.date,10),time=field(body.time,5)
    check(date>=today&&/^\d{4}-\d{2}-\d{2}$/.test(date)&&/^\d\d:\d\d$/.test(time))
    check(/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time)&&Number.isFinite(Date.parse(date))&&new Date(date).toISOString().slice(0,10)===date)
    const info={date,time,status:'Confirmed',type:'Demo',location:lead.area,mode:'Offline'}
    if(meeting)Object.assign(meeting,info)
    else s.meetings.unshift({id:randomUUID(),lead:lead.id,created:today,team:lead.team,partner:me.id,...info})
    return
  }
  if(action==='stage'){
    check(['Visited','Interested','Not interested','Negotiation'].includes(body.status))
    if(body.status!=='Visited'&&visit&&!meeting&&!active){
      lead.status=body.status
      visit.interest=body.status
      return
    }
    if(partner&&!outcome)check(meeting&&body.status==='Visited',409)
    if(outcome)lead.saleStarted ||= today
    lead.status=body.status
    if(meeting)Object.assign(meeting,{status:'Held',outcome:lead.status})
    if(active)active.status='Completed'
    s.visits.unshift({id:randomUUID(),...(active?{task:active.id}:{}),created:today,actual:new Date().toISOString(),lead:lead.id,team:lead.team,partner:me.id,
      interest:lead.status,notes:outcome&&!body.notes?.trim()?('Meeting · '+lead.status):field(body.notes,1500),outcome:'Met owner',branches:lead.branches})
    return
  }
  check(action==='quote'&&['Interested','Negotiation'].includes(lead.status)&&!active)
  check(!meeting,409)
  s.deals.unshift({id:randomUUID(),price:CRM.price,lead:lead.id,team:lead.team,partner:me.id,marketing:admin?'admin':dist?'distributor':'partner',
    status:'Pending',scope:field(body.scope,1500),created:today,confirmed:true})
}

export function handover(db,me,body){
  const project=by(db.d.projects,body.id)
  check(me.role==='Admin'&&project,403)
  const deal=by(db.s.deals,project.sale)
  check(deal?.paidAt&&!deal.paymentHold&&project.status==='Completed'&&!project.handover&&!project.setupSeal,409)
  const links=['admin','manager','staff','client'].map(role=>{
    const link=field(body[role],500)
    let url
    try{url=new URL(link)}catch{check(false,422)}
    check(url.protocol==='https:'&&!url.username&&!url.password&&link.startsWith('https://'))
    return {role,link}
  })
  if(deal.ownerRequired)check(/^\d{4}-\d\d-\d\d$/.test(body.expiry)&&body.expiry>businessDate()&&Number.isFinite(Date.parse(body.expiry))&&new Date(body.expiry).toISOString().slice(0,10)===body.expiry)
  project.handover={links,...(deal.ownerRequired?{expiry:body.expiry}:{}),owner:field(body.owner),date:businessDate(),by:me.id}
  project.events.unshift({date:businessDate(),time:Date.now(),text:deal.ownerRequired?'Dashboard links ready for setup':'On-site setup and handover confirmed'})
}

/** Stored with the project so assignment, access and updates stay in sync. */
export function bugAction(db,me,body){
  // assemble shares row bodies with sync's comparison snapshot.
  const index=db.d.projects.findIndex(project=>project.id===body.id)
  const p=structuredClone(db.d.projects[index])
  const self=p?.selfDevelopment&&me.role==='Admin'&&me.id===p.developer
  check(p&&(!p.selfDevelopment||self),403)
  const date=businessDate()
  const time=Date.now()
  let text
  if(body.action==='report'){
    check(me.role==='Admin',403)
    check(['Submitted','Completed'].includes(p.status),409)
    const developer=by(db.a.users,p.developer)
    check((self||developer?.role==='Developer'&&developer.status==='Active')&&body.developer===p.developer,409)
    const {priority='Normal',due='',mediaId}=body
    check(['Normal','High','Critical'].includes(priority))
    check(due===''||typeof due==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(due)&&Number.isFinite(Date.parse(due))&&new Date(due).toISOString().slice(0,10)===due)
    if(mediaId)check(typeof mediaId==='string'&&mediaId.length<=64)
    const title=field(body.title,120),description=field(body.description,2000)
    const bugs=p.bugs??=[]
    check(!bugs.some(b=>!b.fixedAt&&b.title===title&&b.description===description),409)
    bugs.unshift({id:randomUUID(),title,description,priority,due,...(mediaId?{mediaId}:{}),reportedAt:time,date,stage:p.status,reportedBy:me.id})
    text='Bug reported · '+title
  }else if(['verify','reopen'].includes(body.action)){
    check(me.role==='Admin',403)
    const bug=by(p.bugs||[],body.bugId)
    check(bug?.fixedAt&&bug.fixedAt===body.fixedAt&&p.status!=='Cancelled',409)
    if(body.action==='verify'){
      check(!bug.closedAt,409)
      Object.assign(bug,{closedAt:time,closedBy:me.id})
      text='Fix verified · '+bug.title
    }else{
      const reason=field(body.reason,1000)
      const {resolution,fixedAt,fixedBy,closedAt,closedBy}=bug
      ;(bug.history??=[]).push({resolution,fixedAt,fixedBy,closedAt,closedBy,reason,date,by:me.id})
      for(const key of ['resolution','fixedAt','fixedBy','fixedDate','closedAt','closedBy'])delete bug[key]
      text='Bug reopened · '+bug.title
    }
  }else{
    check(body.action==='fix'&&(self||me.role==='Developer'&&me.id===p.developer),403)
    const bug=by(p.bugs||[],body.bugId)
    check(bug&&!bug.fixedAt&&p.status!=='Cancelled',409)
    Object.assign(bug,{resolution:field(body.resolution,1000),fixedAt:time,fixedDate:date,fixedBy:me.id})
    text='Fix submitted for review · '+bug.title
  }
  p.events.unshift({date,time,text})
  if(!self&&['report','reopen','verify'].includes(body.action)){
    db.d.notices.unshift({id:randomUUID(),developer:p.developer,date,text:p.name+' · '+text})
  }
  db.d.projects[index]=p
}
