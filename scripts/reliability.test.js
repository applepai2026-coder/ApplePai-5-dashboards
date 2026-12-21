import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {randomUUID} from 'node:crypto'
import {PGlite} from '@electric-sql/pglite'
import {assemble,scope} from '../server/domain.js'
import {recordDiff,readRecords,sync} from '../server/records.js'
import {writeKey,receipt,acknowledge} from '../server/receipts.js'
import {sendBusiness} from '../src/features/businessTransport.js'
import {checkpoint} from '../src/features/admin/formSave.js'

test('10,000 records: prepend, change and delete do not rewrite their neighbours',()=>{
  const rows=Array.from({length:10000},(_,i)=>({kind:'leads',id:String(i),body:{id:String(i)},position:i}))
  const db=structuredClone(assemble(rows,{}))
  db.s.leads.shift()
  db.s.leads[100].name='Changed'
  db.s.leads.unshift({id:'new'})
  const delta=recordDiff(db,rows)
  assert.deepEqual(delta.writes.map(r=>r.id),['new','101'])
  assert.deepEqual(delta.deletions,[{kind:'leads',id:'0'}])
  db.s.leads.reverse()
  assert.equal(recordDiff(db,rows).writes[0].position,0)
})
test('rejected Admin save restores references captured by payment forms',()=>{
  const receipt={id:'r',status:'Pending'}
  const db={a:{receipts:[receipt],logs:[]}}
  const undo=checkpoint(db)
  receipt.status='Verified'
  receipt.date='today'
  db.a.receipts.unshift({id:'x'})
  db.a.logs=[{id:'l'}]
  undo()
  assert.deepEqual(db.a,{receipts:[{id:'r',status:'Pending'}],logs:[]})
  assert.equal(db.a.receipts[0],receipt)
})
test('dropped response retries identical payload only for reads and protected writes',async()=>{
  for(const op of ['save','upload','load','project','expense','bug','reset','endSessions','purgePreview','changePassword']){
    const seen=[]
    const send=async(url,opts)=>{
      seen.push(opts.body)
      if(seen.length===1)throw Error('connection lost')
      return Response.json({replayed:true})
    }
    const req=sendBusiness({op,requestId:randomUUID()},'test',()=>true,send,async()=>{})
    if(['save','upload','load','project','expense','bug'].includes(op)){
      assert((await req).result.replayed)
      assert.equal(seen.length,2)
      assert.equal(seen[0],seen[1])
    }else{
      await assert.rejects(req,{uncertain:true})
      assert.equal(seen.length,1)
    }
  }
})
test('repeated gateway errors leave the write unconfirmed for manual retry',async()=>{
  const sent=[]
  await assert.rejects(sendBusiness({op:'save',requestId:randomUUID()},'test',()=>true,async(_,options)=>{
    sent.push(options.body)
    return Response.json({error:'Gateway timeout'},{status:504})
  },async()=>{}),{uncertain:true})
  assert.equal(sent.length,2)
  assert.equal(sent[0],sent[1])
})
test('no replay on conflicts, role rejection or account switch',async()=>{
  for(const status of [401,403,409,422]){
    let calls=0
    const send=async()=>{calls++;return Response.json({error:'denied'},{status})}
    await sendBusiness({op:'save',requestId:randomUUID()},'test',()=>true,send)
    assert.equal(calls,1)
  }
  let valid=true
  await assert.rejects(sendBusiness({op:'load'},'test',()=>valid,async()=>{throw Error()},async()=>{valid=false}),/Session changed/)
})
test('role reads, batching, replay protection, permissions and rollback in PostgreSQL',async()=>{
 const pg=new PGlite()
 const wrap=db=>async(parts,...values)=>(await db.query(parts.reduce((a,b,i)=>a+'$'+i+b),values)).rows
 const sql=wrap(pg)
 try{
   await pg.exec('create role anon;create role authenticated;create schema auth;create table auth.users(id uuid primary key)')
   for(const migration of ['202612180001_operations','202612220001_access','202612230001_reliability','202612230001_reliability'])
     await pg.exec(readFileSync('supabase/migrations/'+migration+'.sql','utf8'))
   const [acl]=await sql`select relrowsecurity as rls,has_table_privilege('authenticated',oid,'select') as can_read from pg_class where relname='write_receipts'`
   assert.deepEqual(acl,{rls:true,can_read:false})
   const db=assemble([],{})
   const owner={id:'admin',role:'Admin'},dev={id:'dev',role:'Developer'},dist={id:'dist',role:'Distributor',name:'Distributor'}
   const partner={id:'rep',team:'ours',role:'Partner'}
   db.a.users=[owner,dev,dist]
   db.s.teams=[{id:'ours',distributor:'dist'},{id:'theirs',distributor:'other'}]
   db.s.partners=[partner,{id:'another',team:'theirs'}]
   db.s.leads=Array.from({length:501},(_,i)=>({id:'lead'+i,team:i%2?'theirs':'ours'}))
   db.s.tasks=[{id:'one',team:'ours',partner:'rep',lead:'lead0',status:'Completed'},
     {id:'two',team:'ours',partner:'rep',lead:'lead2',status:'Cancelled'},
     {id:'three',team:'theirs',partner:'another',lead:'lead3',status:'Completed'}]
   db.s.alerts=[{id:'msg',recipient:'rep'},{id:'other',recipient:'other'}]
   db.a.enquiries=[{id:'private'}]
   db.d.projects=[{id:'mine',developer:'dev',sale:'s'},{id:'other',developer:'other',sale:'x'}]
   await sync(sql,db,[])
   const all=await readRecords(sql,owner)
   assert.deepEqual(recordDiff(db,all),{writes:[],deletions:[]})
   for(const actor of [owner,dev,dist,partner]){
     const subset=await readRecords(sql,actor)
     if(actor!==owner)assert(!subset.some(r=>r.id==='private'||r.id==='other'))
     assert.deepEqual(scope(assemble(subset,{}),actor,{}),scope(db,actor,{}))
   }
   const actor=randomUUID()
   await sql`insert into auth.users values (${actor})`
   const input={op:'save',requestId:randomUUID(),changes:[]}
   const key=writeKey(actor,input)
   assert.equal(await receipt(sql,key),null)
   await assert.rejects(pg.transaction(async tx=>{
     await acknowledge(wrap(tx),key,1)
     throw Error('rollback')
   }),/rollback/)
   assert.equal(await receipt(sql,key),null)
   db.s.leads.shift()
   db.s.leads.unshift({id:'fresh',team:'ours'})
   await pg.transaction(async tx=>{
     await sync(wrap(tx),db,all)
     await acknowledge(wrap(tx),key,2)
   })
   assert.equal(Number((await receipt(sql,key)).revision),2)
   assert.deepEqual(assemble(await readRecords(sql,owner),{}).s.leads,db.s.leads)
   await assert.rejects(receipt(sql,writeKey(actor,{...input,changes:[1]})),{status:409})
   assert.equal(await receipt(sql,writeKey(randomUUID(),input)),null)
   const media=randomUUID()
   await sql`insert into applepai_ops.media values(${media},${actor},'projects','https://res.cloudinary.com/edrhskoy/image/authenticated/v1/demo.png')`
   const upload=writeKey(actor,{op:'upload',requestId:randomUUID(),file:'test'})
   await acknowledge(sql,upload,2,media)
   assert.equal((await receipt(sql,upload)).media_id,media)
 }finally{await pg.close()}
})
