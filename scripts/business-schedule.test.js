import test from 'node:test'
import assert from 'node:assert/strict'
import {PGlite} from '@electric-sql/pglite'
import {readFileSync} from 'node:fs'
test('Scheduled delivery and due reminders post once across all roles and skip inactive or cancelled work',async()=>{
 const pg=new PGlite()
 try{
  await pg.exec("create role anon; create role authenticated;create schema auth;create table auth.users(id uuid primary key)")
  await pg.exec(readFileSync('supabase/migrations/202612180001_operations.sql','utf8'))
  const migration=readFileSync('supabase/migrations/202612280002_business_schedule.sql','utf8').replace('create extension if not exists pg_cron;','').replace(/select cron.schedule.*;/,'').replace(':= now();',":= '2026-12-30 09:00+05:30';")
  await pg.exec(migration)
  const add=(kind,id,fields)=>pg.query('insert into applepai_ops.records(kind,id,body,position) values($1,$2,$3,0)',[kind,id,JSON.stringify({id,...fields})])
  for(const role of ['Developer','Distributor','Partner','Admin','Inactive'])await add(role==='Partner'?'partners':'users',role,{role,team:'t',status:role==='Inactive'?'Inactive':'Active'})
  const msg={recipients:['Developer','Distributor','Partner','Admin','Inactive'],status:'Scheduled',title:'News',body:'Message'}
  await add('messages','now',{...msg,schedule:'2026-12-29T14:30:00Z'})
  await add('messages','later',{...msg,schedule:'2026-12-31T14:30:00Z'})
  await add('messages','no',{...msg,status:'Cancelled'})
  await add('teams','t',{distributor:'Distributor'})
  await add('leads','l',{name:'Salon',team:'t'})
  const date='2026-12-30',job={lead:'l',team:'t',date,partner:'Partner'}
  await add('tasks','t1',{...job,status:'Assigned'})
  await add('meetings','m1',{...job,status:'Confirmed',partner:'Distributor'})
  await add('meetings','m2',{...job,status:'Cancelled'})
  await add('projects','p1',{developer:'Developer',name:'Test',due:date,status:'In progress',bugs:[{id:'b',due:date,title:'Bug'}]})
  const run=async()=> (await pg.query('select applepai_ops.dispatch_business() as n')).rows[0].n
  assert.equal(await run(),5)
  assert.equal(await run(),0)
  const {rows}=await pg.query("select body from applepai_ops.records where kind in ('alerts','notices')")
  assert.equal(rows.length,8)
  assert.equal(rows.filter(r=>r.body.developer==='Developer').length,3)
  assert.equal((await pg.query('select revision from applepai_ops.workspace')).rows[0].revision,1)
 }finally{await pg.close()}
})
