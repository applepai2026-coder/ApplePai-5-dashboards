import test from 'node:test'
import assert from 'node:assert/strict'
import {assemble,scope,merge} from '../server/domain.js'
import {markPaid,settleDistributor,partnerTransfer,confirmTransfer} from '../src/features/business.js'
import {readFileSync} from 'node:fs'
import {PGlite} from '@electric-sql/pglite'
const user=(id,role)=>({id,email:id+'@example.org',status:'Active',role})
const admin=user('admin','Admin'),dist=user('dist','Distributor'),dev=user('dev','Developer'),partner={...user('p','Partner'),team:'t'}
function data(){
 const db=assemble([],{})
 db.a.users=[admin,dist,dev]
 db.s.teams=[{id:'t',distributor:'dist'},{id:'other',distributor:'x'}]
 db.s.partners=[partner]
 db.s.leads=[{id:'l',team:'t'},{id:'o',team:'other'}]
 db.s.tasks=[{id:'task',partner:'p',team:'t',lead:'l',status:'Assigned'}]
 return db
}
test('private migration reruns with RLS on every table',async()=>{
 const pg=new PGlite()
 try{
 await pg.exec('create role anon;create role authenticated;create schema auth;create table auth.users(id uuid primary key);')
 const sql=readFileSync('supabase/migrations/202612180001_operations.sql','utf8').trim()
 await pg.exec(sql);await pg.exec(sql)
 const result=await pg.query("select * from pg_tables where schemaname='applepai_ops' and rowsecurity")
 assert.equal(result.rows.length,5)
 }finally{await pg.close()}
})
test('scoped sales and task transitions',()=>{
 const db=data()
 for(const actor of [dist,partner]){
 const view=structuredClone(scope(db,actor,{}))
 assert.deepEqual(view.leads.map(r=>r.id),['l'])
 assert.equal(view.users,undefined)
 view.deals.push({id:'q',status:'Approved',price:60000,lead:'l',team:'t',partner:'p'})
 assert.throws(()=>merge(db,actor,{},view))
 }
 const v=structuredClone(scope(db,partner,{}))
 v.tasks[0].status='Completed'
 assert.throws(()=>merge(db,partner,{},v))
 v.tasks[0].status='Accepted'
 assert.equal(merge(db,partner,{},v).s.tasks[0].status,'Accepted')
})
test('verified funds, explicit admin approval, distributor funding and partner confirmation',()=>{
 let db=data()
 const v=structuredClone(db)
 v.s.deals.push({id:'q',status:'Approved',price:60000,lead:'l',team:'t',partner:'p'})
 v.a.invoices.push({id:'q',amount:60000})
 v.a.receipts.push({id:'r',invoice:'q',reference:'ABC',status:'Pending',amount:60000})
 v.s.payments.push({id:'p1',sale:'q',team:'t',lead:'l',partner:'p',amount:3000,partnerAmount:7000,paid:0,partnerFunded:0,partnerPaid:0})
 db=merge(db,admin,{},v)
 let change=structuredClone(db)
 change.a.receipts[0].status='Verified'
 markPaid(change,change.a.invoices[0],'2026-12-18')
 assert.throws(()=>merge(db,admin,{},change))
 delete change.a.invoices[0].paidAt
 db=merge(db,admin,{},change)
 assert.equal(db.s.payments[0].eligible,0)
 change=structuredClone(db)
 markPaid(change,change.a.invoices[0],'2026-12-18')
 db=merge(db,admin,{},change)
 change=structuredClone(db)
 settleDistributor(change,'p1','BANK','2026-12-18')
 db=merge(db,admin,{},change)
 let sales=structuredClone(scope(db,dist,{}))
 sales.payments[0]=partnerTransfer(sales.payments[0],'TEAM','2026-12-18')
 db=merge(db,dist,{},sales)
 sales=structuredClone(scope(db,partner,{}))
 sales.payments[0]=confirmTransfer(sales.payments[0],'2026-12-18')
 assert.equal(merge(db,partner,{},sales).s.payments[0].partnerPaid,7000)
})
test('developer can acknowledge but cannot approve or change the project fee',()=>{
 const db=data()
 db.s.deals.push({id:'sale',status:'Approved',paidAt:'2026-12-18'})
 db.a.invoices.push({id:'sale',amount:60000,paidAt:'2026-12-18'})
 db.a.receipts.push({invoice:'sale',status:'Verified',amount:60000})
 db.d.projects.push({id:'project',sale:'sale',developer:'dev',credentials:[],fee:10000,status:'New assignment',steps:[],blockers:[],deliveries:[]})
 const view=structuredClone(scope(db,dev,{}))
 view.projects[0].status='In progress'
 assert.equal(merge(db,dev,{},view).d.projects[0].status,'In progress')
 view.projects[0].fee=50000
 assert.throws(()=>merge(db,dev,{},view))
 view.projects[0].fee=10000
 view.projects[0].status='Completed'
 assert.throws(()=>merge(db,dev,{},view))
})

test('four roles exchange assignments, visits, sales and verified delivery through PostgreSQL',async()=>{
 const pg=new PGlite()
 try{
  await pg.exec('create role anon;create role authenticated;create schema auth;create table auth.users(id uuid primary key);')
  await pg.exec(readFileSync('supabase/migrations/202612180001_operations.sql','utf8').trim())
  const {groups}=await import('../server/domain.js')
  const {approveDelivery}=await import('../src/features/business.js')
  const prefs={}
  async function read(){
    return assemble((await pg.query('select * from applepai_ops.records order by position')).rows,prefs)
  }
  async function commit(actor,edit){
    const db=await read()
    const view=structuredClone(scope(db,actor,prefs))
    edit(view)
    const result=merge(db,actor,prefs,view)
    await pg.transaction(async tx=>{
      for(const [section,keys] of Object.entries(groups))for(const kind of keys){
        for(const [i,row] of result[section][kind].entries()){
          await tx.query('insert into applepai_ops.records(kind,id,position,body) values($1,$2,$3,$4) on conflict(kind,id) do update set body=excluded.body,position=excluded.position',[kind,row.id,i,JSON.stringify(row)])
        }
      }
    })
  }
  await commit(admin,v=>{Object.assign(v,data());v.s.tasks=[]})
  await commit(dist,v=>v.tasks.push(data().s.tasks[0]))
  for(const status of ['Accepted','In progress'])await commit(partner,v=>{v.tasks[0].status=status})
  const shared={lead:'l',partner:'p',team:'t'}
  await commit(partner,v=>{
    v.tasks[0].status='Completed'
    v.visits.push({...shared,id:'visit',task:'task'})
    v.leads[0].status='Interested'
  })
  assert.equal(scope(await read(),dist,prefs).visits[0].task,'task')
  await commit(partner,v=>v.deals.push({...shared,id:'sale',status:'Pending',price:60000}))
  await commit(admin,v=>{
    assert.equal(v.s.deals[0].status,'Pending')
    v.s.deals[0].status='Approved'
    v.a.invoices.push({id:'sale',amount:60000})
    v.s.payments.push({...shared,id:'fund',sale:'sale',amount:3000,partnerAmount:7000,paid:0,partnerPaid:0,partnerFunded:0})
  })
  const assign=()=>commit(admin,v=>{
    v.d.projects.push({id:'build',sale:'sale',developer:'dev',fee:10000,credentials:[],steps:[{title:'Delivery'}],status:'New assignment',blockers:[],transactions:[],deliveries:[],payment:'Estimated'})
  })
  await assert.rejects(assign)
  await commit(admin,v=>v.a.receipts.push({id:'pay',invoice:'sale',reference:'TEST',amount:60000,status:'Pending'}))
  await commit(admin,v=>v.a.receipts[0].status='Verified')
  await assert.rejects(assign)
  await commit(admin,v=>markPaid(v,v.a.invoices[0],'2026-12-18'))
  await assign()
  await commit(dev,v=>{v.projects[0].status='In progress'})
  await commit(dev,v=>{
    const p=v.projects[0]
    p.steps[0].done=true
    p.deliveries.push({notes:'Test delivery'})
    p.status='Submitted'
  })
  await commit(admin,v=>approveDelivery(v.d.projects[0],'2026-12-18'))
  const result=await read()
  assert.equal(scope(result,dev,prefs).projects[0].payment,'Eligible')
  assert.equal(scope(result,partner,prefs).payments[0].partnerEligible,7000)
  assert.equal(scope(result,dist,prefs).payments[0].eligible,3000)
  assert.equal(scope(result,partner,prefs).projects,undefined)
 }finally{await pg.close()}
})
