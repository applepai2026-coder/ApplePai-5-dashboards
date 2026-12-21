import test from 'node:test'
import assert from 'node:assert/strict'
import {buildPractice} from './practiceData.js'
import {practiceAction} from '../server/practice.js'
import {portfolio} from '../src/features/distributor/portfolio.js'
import {changesFor} from '../src/features/businessChanges.js'

const ids={Developer:'dev',Partner:'rep',Distributor:'dist'}
function fixture(){
 const state=JSON.parse(JSON.stringify(buildPractice(ids)))
 return (role,body={op:'load'})=>practiceAction(state,{role,id:ids[role]},body)
}
test('each practice sales stage covers self, assigned partner and personal views',()=>{
 const run=fixture()
 const all=portfolio(run('Distributor'))
 const personal=portfolio(run('Partner'),true)
 assert.equal(all.filter(r=>r.bucket===0).length,3)
 for(const rows of [all.filter(r=>r.rep),all.filter(r=>!r.rep),personal]){
   for(const status of ['Not started yet','Started','Meeting scheduled','Visited','Negotiating','Interested','Not interested','Ready for payment','Completed','Paid','Rejected'])
     assert.ok(rows.filter(r=>r.status===status).length>=3,status)
 }
 const id=all.find(r=>!r.bucket).lead.id
 run('Distributor',{op:'project',action:'assign',id,team:'practice-west',seller:'rep',date:'2099-01-01'})
 run('Partner',{op:'project',action:'start',id})
 assert.equal(portfolio(run('Distributor')).find(r=>r.lead.id===id).status,'Started')
 assert.throws(()=>run('Partner',{op:'vault'}))
 assert.throws(()=>run('Admin'))
})
test('developer test projects are editable and resolving one bug preserves its siblings',()=>{
 const run=fixture()
 const view=run('Developer')
 for(const status of ['New assignment','Submitted','Completed','In progress','Revision requested','Cancelled'])
   assert.ok(view.projects.filter(p=>p.status===status).length>=3)
 const next=structuredClone(view)
 const assignment=next.projects.find(p=>p.status==='New assignment')
 assignment.status='In progress'
 const saved=run('Developer',{op:'save',changes:changesFor('Developer',view,next)})
 assert.equal(saved.projects.find(p=>p.id===assignment.id).status,'In progress')
 const project=saved.projects.find(p=>p.bugs?.filter(b=>!b.fixedAt).length===3)
 const bug=project.bugs.find(b=>!b.fixedAt)
 run('Developer',{op:'bug',id:project.id,action:'fix',bugId:bug.id,resolution:'Retested.'})
 assert.equal(run('Developer').projects.find(p=>p.id===project.id).bugs.filter(b=>!b.fixedAt).length,2)
})

test('workspace startup binds the member and session to the correct audit columns',async()=>{
  const {recordSignIn}=await import('../server/security.js')
  const session=crypto.randomUUID()
  const writes=[]
  const sql=(_strings,...values)=>writes.push(values)
  for(const id of Object.values(ids))await recordSignIn(sql,id,session)
  assert.deepEqual(writes,Object.values(ids).map(id=>[id,id,'Signed in',false,session]))
  assert.throws(()=>recordSignIn(sql,ids.Developer,undefined),{status:401})
})
