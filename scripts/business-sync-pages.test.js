import test from 'node:test'
import assert from 'node:assert/strict'
import {PGlite} from '@electric-sql/pglite'
import {readFileSync} from 'node:fs'
import {randomUUID} from 'node:crypto'
import {snapshotPage} from '../server/snapshot.js'
import {knownParts,assemblePages,projectBase} from '../src/features/businessSnapshot.js'
import {checkProjectRevision} from '../server/changes.js'
import {readWorkspace,audienceFor} from '../server/records.js'

const data=Array.from({length:600},(_,i)=>({id:String(i),text:'QA '+i}))
function snapshot(role,revision=1){
  const group={projects:structuredClone(data),alerts:[],profile:{name:'Test'}}
  return {revision,me:{role,id:'test'},data:role==='Admin'?{a:{settings:{}},s:{},d:group}:group}
}
function response(view,request){
  return {res:{ok:true},result:JSON.parse(JSON.stringify(snapshotPage(view,{syncFormat:1,...request},3000)))}
}
for(const role of ['Admin','Distributor','Partner','Developer'])test(role+' pages reuse unchanged records, never local edits',async()=>{
 const view=snapshot(role)
 if(role==='Admin')view.data.s={teams:[]}
 const get=async(request)=>response(view,request)
 const first=await assemblePages(await get({}),null,get,()=>true)
 assert.deepEqual(first.result,view)
 const rows=x=>role==='Admin'?x.data.d.projects:x.data.projects
 rows(first.result)[599].text='unsaved'
 rows(view).unshift({id:'latest'})
 view.revision++
 const second=await get({known:knownParts(first.result)})
 assert.ok(second.result.delta.parts.some(p=>!Object.hasOwn(p,'value')))
 assert.ok(JSON.stringify(second).length<JSON.stringify(view).length/2)
 const updated=await assemblePages(second,first.result,get,()=>true)
 assert.deepEqual(updated.result,view)
 assert.equal(snapshotPage(view,{}),view)
})
test('a revision change mid-page restarts the read, never combining versions',async()=>{
 const first=response(snapshot('Developer'),{})
 const latest=snapshot('Developer',2)
 latest.data.projects[0].text='reassigned'
 const read=req=>response(latest,req)
 assert.deepEqual((await assemblePages(first,null,read,()=>true)).result,latest)
 await assert.rejects(assemblePages(first,null,()=>response(snapshot('Partner'),{}),()=>true),/Workspace changed/)
 await assert.rejects(assemblePages(first,null,read,()=>false),/Session changed/)
})
test('sales commands tolerate unrelated writes but reject concurrent work on the same sale',()=>{
 const sales={leads:[{id:'a'},{id:'b'}],tasks:[],visits:[],deals:[],meetings:[]}
 const command={revision:1,action:'start',id:'a',base:structuredClone(projectBase(sales,'start','a'))}
 sales.tasks.push({lead:'b',id:'unrelated'})
 checkProjectRevision(sales,command,2)
 sales.tasks.push({lead:'a',id:'same'})
 assert.throws(()=>checkProjectRevision(sales,command,3),{status:409})
 assert.throws(()=>checkProjectRevision(sales,{...command,base:null},3),{status:409})
})
test('PostgreSQL cursor, selective role notifications, broad fallback and preference updates',async()=>{
 const pg=new PGlite()
 const sql=async(parts,...values)=>(await pg.query(parts.reduce((a,b,i)=>a+'$'+i+b),values)).rows
 try{
   await pg.exec("create role anon;create role authenticated;create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql as 'select null::uuid';create publication supabase_realtime;")
   for(const name of ['202612180001_operations','202612210001_business_sync','202612280001_scoped_sync','202612280001_scoped_sync'])
     await pg.exec(readFileSync('supabase/migrations/'+name+'.sql','utf8'))
   const roles=['Admin','Distributor','Partner','Developer']
   for(const role of roles){
     const user=randomUUID()
     await sql`insert into auth.users values(${user})`
     await sql`insert into applepai_ops.identities values(${user},${role})`
     await sql`insert into applepai_ops.records(kind,id,body,position) values(${role==='Partner'?'partners':'users'},${role},${JSON.stringify({id:role,role})},0)`
   }
   await pg.exec("insert into applepai_ops.records(kind,id,body,position) select 'logs',i::text,jsonb_build_object('id',i::text),1 from generate_series(1,2001) i")
   const rows=await readWorkspace(sql)
   assert.equal(new Set(rows.map(r=>r.id)).size,2005)
   async function fire(audience,extra=''){
     const read=async()=>Object.fromEntries((await sql`select member_id,signal from applepai_ops.identities join public.applepai_sync on recipient=user_id`).map(x=>[x.member_id,x.signal]))
     const old=await read()
     await pg.exec('begin;'+(audience?"select set_config('applepai.audience','"+audience+"',true);":"")+'update applepai_ops.workspace set revision=revision+1'+extra+';commit;')
     const next=await read()
     return roles.filter(r=>next[r]!==old[r])
   }
   assert.deepEqual(await fire(),roles)
   assert.deepEqual(await fire(audienceFor([{kind:'tasks'}])),roles.slice(0,3))
   assert.deepEqual(await fire(audienceFor([{kind:'projects'},{kind:'logs'}])),['Admin','Developer'])
   assert.deepEqual(await fire('admin'),['Admin'])
   assert.deepEqual(await fire('sales',",preferences='{\"changed\":true}'"),roles)
   assert.deepEqual(await fire(audienceFor([{kind:'payouts'}])),roles)
   assert.deepEqual(await fire(),roles)
 }finally{await pg.close()}
})

test('failed continuation never publishes a partial workspace',async()=>{
 const first=response(snapshot('Partner'),{})
 await assert.rejects(assemblePages(first,null,async()=>({res:{status:503},result:{}}),()=>true),/Refresh interrupted/)
})
