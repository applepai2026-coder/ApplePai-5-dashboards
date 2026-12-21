import {assemble} from '../server/domain.js'
import {projectAction,bugAction} from '../server/projects.js'
import {CRM,markPaid} from '../src/features/business.js'
import {day} from '../src/features/distributor/data.js'
import {approveSale} from '../src/features/admin/model.js'

export function buildPractice(ids,previous=[],names={}){
  const db=assemble([],{}),{a,s,d}=db
  const user=(role,name,id)=>({role,id,name,status:'Active',email:id+'@example.invalid',area:'Pune'})
  const admin=user('Admin','Test Admin','practice-admin')
  const dist=user('Distributor',names.Distributor||'Test Distributor',ids.Distributor)
  const partner={...user('Partner',names.Partner||'Test Partner',ids.Partner),team:'practice-west'}
  const dev=user('Developer',names.Developer||'Test Developer',ids.Developer)
  a.users=[admin,dist,dev]
  s.teams=['West','East','Central'].map(name=>({id:'practice-'+name.toLowerCase(),name:name+' team',area:name,distributor:dist.id,created:day()}))
  s.partners=[partner,{...user('Partner','Anya Shah','test-anya'),team:s.teams[1].id},{...user('Partner','Adi Sen','test-adi'),team:s.teams[2].id}]
  const run=(actor,action,args)=>projectAction(db,actor,{action,...args},{})
  let serial=0
  const states=['Assigned','Accepted','Started','Scheduled','Visited','Negotiation','Interested','Not interested','Pending','Ready','Completed','Paid','Rejected','Declined']
  for(const actor of [partner,dist]){
    for(const status of actor===dist?['Unassigned',...states]:states){
      for(let i=0;i<3;i++){
        const n=++serial
        const name=['Mango','Iris','Peony','Lotus','Juniper','Mint','Amber','Olive','Rose','Palm'][n%10]
        const area=['Baner','Kothrud','Aundh'][i]
        run(dist,'create',{name:name+' '+['Salon','Studio','Hair Spa'][i]+' · T'+n,city:'Pune',owner:['Sam','Riya','Dev'][i]+' (test)',phone:String(9000000000+n),area,branches:i+1,
          seller:status==='Unassigned'?'unassigned':actor===dist?'self':partner.id,team:partner.team,date:day(i)})
        const lead=s.leads[0],id=lead.id
        lead.phone='TEST-'+String(n).padStart(3,'0')
        if(['Unassigned','Assigned'].includes(status))continue
        if(status==='Accepted'){if(actor===partner)s.tasks[0].status='Accepted';continue}
        run(actor,'start',{id})
        if(status==='Started')continue
        if(status==='Rejected'){run(actor,'reject',{id,reason:'Owner chose a different product'});continue}
        run(actor,'meeting',{id,date:day(),time:['10:00','14:00','17:00'][i]})
        if(status==='Scheduled')continue
        run(actor,'stage',{id,status:'Visited',notes:'Met the owner and demonstrated appointment booking.'})
        if(status==='Visited')continue
        run(actor,'stage',{id,status:['Negotiation','Not interested'].includes(status)?status:'Interested'})
        if(['Negotiation','Interested','Not interested'].includes(status))continue
        run(actor,'quote',{id,scope:'Salon CRM with appointment booking and billing'})
        const deal=s.deals[0]
        if(status==='Declined'){run(actor,'reject',{id,reason:'Quotation declined'});continue}
        if(status==='Pending')continue
        approveSale(db,deal)
        if(status==='Ready')continue
        const invoice=a.invoices[0]
        a.receipts.push({id:'test-receipt-'+n,invoice:invoice.id,status:'Verified',amount:CRM.price,date:day()})
        markPaid(db,invoice,day())
        deal.captured=true
        if(status==='Paid'){
          const p=s.payments[0]
          Object.assign(p,{paid:p.amount,partnerPaid:p.partnerAmount,partnerFunded:p.partnerAmount,paidAt:day(),partnerPaidAt:day()})
          for(const [role,amount] of [['Distributor',p.amount],['Partner',p.partnerAmount]]){
            if(!amount)continue
            const ref='TEST-'+role+n
            a.payouts.push({id:ref,item:p.id+role,name:lead.name,date:day(),payee:ids[role],reference:ref,amount,mediaId:ref})
          }
        }
      }
    }
  }
  d.projects=structuredClone(previous)
  for(const status of ['New assignment','In progress','Revision requested','Submitted','Completed','Cancelled']){
    const count=status==='Submitted'?9:status==='Completed'?6:3
    for(let i=0;i<count;i++){
      const id='TEST-WORK-'+(++serial), ready=['Completed','Submitted'].includes(status),paid=status==='Completed'&&i>=3
      const due=day(status==='Submitted'?[2,0,-2][i%3]:i===0?-1:i+1)
      const project={id,name:['Saffron','Orchid','Ivy'][i%3]+' Studio · T'+serial,developer:dev.id,assignedAt:day(),status,due,
        scope:'Set up appointments, staff rosters and salon billing.',fee:CRM.developer,priority:['High','Medium','Low'][i%3],branches:1,city:'Pune',
        steps:['Build calendar','Configure staff access','Test billing'].map((title,k)=>({title,owner:'You',due,done:ready||(status!=='New assignment'&&k<i%3)})),
        assets:[],credentials:[],events:[{date:day(),text:'Test project · '+status}],blockers:[],
        payment:status==='Completed'?paid?'Received':'Eligible':'Estimated',
        transactions:status==='Completed'?[{date:day(),status:'Approved'},...(paid?[{date:day(),status:'Received',reference:id}]:[])]:[],
        deliveries:ready?[{date:day(),notes:'Sample delivery',proof:'Test walkthrough',live:'https://example.invalid',demo:'https://example.invalid'}]:[]}
      if(status==='Revision requested')project.feedback='Adjust mobile calendar spacing and retest.'
      d.projects.push(project)
      if(!ready)continue
      for(const [title,description] of [
        ['Calendar scroll','Selecting a date scrolls back to the current week.'],
        ['Receipt layout','The invoice total overlaps the footer on narrow screens.'],
        ['Staff availability','A day off still appears as bookable after refreshing.'],
        ['Service search','Trailing spaces hide exact matches.']
      ]){
        bugAction(db,admin,{id,developer:dev.id,action:'report',title,description})
        if(title==='Service search'||i===2)bugAction(db,dev,{id,action:'fix',bugId:d.projects.at(-1).bugs[0].id,resolution:'Verified the correction on mobile and desktop.'})
      }
    }
  }
  return {db,prefs:{}}
}
