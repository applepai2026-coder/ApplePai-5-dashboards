import test from 'node:test'
import assert from 'node:assert/strict'
import {assemble,merge,scope} from '../server/domain.js'
import {projectAction} from '../server/projects.js'
import {projectIndex,activity,matchesProject,supportEnd} from '../src/features/admin/projectIndex.js'
import {businessDate} from '../src/features/projectRules.js'
import {approveSale} from '../src/features/admin/model.js'
import {markPaid} from '../src/features/business.js'

const admin={id:'admin',email:'admin@example.invalid',name:'Admin',role:'Admin',status:'Active'}
const dist={id:'dist',email:'sales@example.invalid',name:'Sales',role:'Distributor',status:'Active'}
const rep={id:'rep',email:'field@example.invalid',name:'Field',team:'team',role:'Partner',status:'Active'}
const date=businessDate()
function fixture(){
 let db=assemble([],{})
 db.a.users=[admin,dist]
 db.s.teams=[{id:'team',distributor:dist.id}]
 db.s.partners=[rep]
 db.a.enquiries=[{id:'web',name:'Owner',salon:'Studio',locality:'West',phone:'9999999999',status:'New',created:date}]
 return {
   get db(){return db},
   row:()=>projectIndex(db)[0],
   act(action,data={},actor=admin){
     const next=structuredClone(db)
     projectAction(next,actor,{action,id:db.s.leads[0]?.id||'web',...data},{})
     db=merge(db,admin,{},next)
   }
 }
}
test('Admin self-sale distinguishes negotiation, rejection, reopening and confirmed customer payment',()=>{
 const f=fixture()
 assert.equal(f.row().status,'New enquiries')
 f.act('convert',{seller:'self'})
 assert.equal(f.row().status,'Assigned')
 f.act('start')
 assert.equal(f.row().status,'Started')
 f.act('meeting',{date,time:'11:30'})
 assert.equal(f.row().status,'Meetings')
 f.act('stage',{status:'Visited',notes:'Visited salon'})
 assert.equal(f.row().status,'Visited')
 f.act('stage',{status:'Negotiation'})
 assert.equal(f.row().status,'Negotiating')
 f.act('stage',{status:'Not interested'})
 assert.equal(f.row().status,'Not interested')
 f.act('reject',{reason:'Not ready'})
 assert.deepEqual(f.row().groups,{Rejected:['Rejected sales']})
 assert.throws(()=>f.act('reopen',{reason:'No'},dist))
 f.act('reopen',{reason:'Requested a follow up'})
 assert.ok(activity(f.db,f.row()).some(e=>e.text.includes('Not ready')))
 f.act('stage',{status:'Interested'})
 assert.equal(f.row().status,'Interested')
 f.act('quote',{scope:'CRM'})
 assert.equal(f.row().status,'Awaiting approval')
 approveSale(f.db,f.row().sale)
 assert.equal(f.row().status,'Ready for payment')
 assert.equal(f.db.s.payments[0].amount,0)
 const invoice=f.db.a.invoices[0]
 assert.throws(()=>markPaid(f.db,invoice,date))
 f.db.a.receipts.push({id:'payment',status:'Verified',invoice:invoice.id,amount:60000,reference:'mock'})
 assert.throws(()=>f.act('reject',{reason:'Cannot void'}))
 markPaid(f.db,invoice,date)
 assert.equal(f.row().status,'Customer paid')
 assert.deepEqual(f.row().groups.Development,['Unassigned'])
 assert.equal(scope(f.db,dist,{}).leads.length,0)
})
test('Distributor and partner updates flow back to Admin without letting Admin reject their work',()=>{
 const f=fixture()
 f.act('convert',{seller:dist.id})
 f.act('assign',{seller:rep.id,team:rep.team,date},dist)
 f.act('start',{},rep)
 assert.equal(f.row().status,'Started')
 assert.ok(matchesProject(f.row(),{partner:rep.id,distributor:dist.id,q:'west',date}))
 assert.throws(()=>f.act('reject',{reason:'Not my assignment'}))
 f.act('meeting',{date,time:'13:00'},rep)
 f.act('stage',{status:'Visited',notes:'Met owner'},rep)
 f.act('stage',{status:'Negotiation'},rep)
 assert.equal(f.row().status,'Negotiating')
 f.act('quote',{scope:'CRM'},rep)
 approveSale(f.db,f.row().sale)
 const [p]=f.db.s.payments
 assert.deepEqual([p.amount,p.partnerAmount],[3000,7000])
 assert.equal(scope(f.db,rep,{}).deals[0].status,'Approved')
 assert.equal(scope(f.db,dist,{}).deals[0].status,'Approved')
})
test('Handover and calendar month support are distinct from a paid sale',()=>{
 assert.equal(supportEnd('2024-01-31'),'2024-02-29')
 const f=fixture()
 f.db.d.projects.push({id:'dev',status:'Completed',customerPaidAt:date})
 const project=()=>projectIndex(f.db,'2026-02-12').find(x=>x.project)
 assert.deepEqual(project().groups.Delivered,['Awaiting handover'])
 f.db.d.projects[0].handover={date:'2026-01-12'}
 assert.deepEqual(project().groups.Delivered,['Handed over','Support expired'])
})
