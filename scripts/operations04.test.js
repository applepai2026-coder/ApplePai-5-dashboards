import test from 'node:test'
import assert from 'node:assert/strict'
import {PGlite} from '@electric-sql/pglite'
import {readFileSync} from 'node:fs'
import {guardSensitiveAction,managedMember} from '../server/access.js'
test('Admin recovery stays out of ordinary reset paths, and sensitive actions need a fresh session',async()=>{
 const admin={id:'admin',role:'Admin',status:'Active'}
 assert.throws(()=>managedMember({a:{users:[admin]},s:{partners:[]}}, {...admin,id:'second'},admin.id),{status:403})
 const guard=(recent,resets,issued)=>guardSensitiveAction(async parts=>parts[0].includes('created_at')?[{recent}]:[{resets,issued}],'s','a','reset','p')
 await guard(true,2,19)
 await assert.rejects(guard(false,0,0),{status:428})
 await assert.rejects(guard(true,3,0),{status:429})
 await assert.rejects(guard(true,0,20),{status:429})
})
test('recovery stages an isolated snapshot and monitor deduplicates admin alerts',async()=>{
 const db=new PGlite()
 try{
 await db.exec("create role anon;create role authenticated;create schema auth;create table auth.users(id uuid primary key);create schema cron;create table cron.job(jobname text,jobid bigint,active boolean);create table cron.job_run_details(jobid bigint,runid bigint,status text)")
 for(const name of ['202612180001_operations','202612200001_preview','202612240001_sales','202612280004_operations']){
  await db.exec(readFileSync('supabase/migrations/'+name+'.sql','utf8').replace(/^select cron.schedule.*$/gm,''))
 }
 await db.exec(`insert into applepai_ops.records values('users','admin','{"id":"admin","role":"Admin","status":"Active"}',0);
 select applepai_ops.backup_business();select applepai_ops.backup_business();
 select applepai_ops.watch_operations();select applepai_ops.watch_operations();`)
 const count=async q=>(await db.query(q)).rows[0].n
 assert.equal(await count('select count(*)::int n from applepai_ops.recovery_points'),1)
 assert.equal(await count("select count(*)::int n from applepai_ops.records where kind='alerts' and body->>'recipient'='admin'"),1)
 assert.equal(await count("select applepai_ops.stage_recovery((select day from applepai_ops.recovery_points))::int n"),1)
 assert.equal(await count('select count(*)::int n from applepai_ops.records'),2)
 await db.exec('set role authenticated')
 await assert.rejects(db.query('select * from applepai_ops.recovery_points'))
 }finally{await db.close()}
})
