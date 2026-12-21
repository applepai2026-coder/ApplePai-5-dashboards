import test from 'node:test'
import assert from 'node:assert/strict'
import {PGlite} from '@electric-sql/pglite'
import {readFileSync} from 'node:fs'
import {operate} from '../api/public.js'
import {purge,summary} from '../server/preview.js'
import {cleanup} from '../api/preview-cleanup.js'
import {seed} from '../crm-preview/src/demo/seed.js'

test('Website enquiries, isolated preview sessions and month cleanup',async()=>{
  const pg=new PGlite()
  try{
    await pg.exec('create role anon;create role authenticated;create schema auth;create table auth.users(id uuid primary key);')
    for(const name of ['202612180001_operations','202612200001_preview']){
      await pg.exec(readFileSync('supabase/migrations/'+name+'.sql','utf8'))
    }
    const sql=async(parts,...args)=>{
      const q=parts.reduce((s,p,i)=>s+(i?'$'+i:'')+p,'')
      return (await pg.query(q,args)).rows
    }
    sql.json=v=>JSON.stringify(v)
    const call=(op,body={})=>operate(sql,{op,key:'a'.repeat(64),...body},{headers:{}})
    await assert.rejects(call('purgePreview'),{status:422})
    await assert.rejects(call('enquiry',{values:{consent:false}}),{status:422})
    const values={name:'Jane',salon:'Sample',email:'test@example.org',phone:'9999999999',branches:1,locality:'Mumbai',topic:'Product demo',time:'Any time',message:'',consent:true}
    const requestId=crypto.randomUUID()
    const {id}=await call('enquiry',{values,requestId})
    assert.equal((await call('enquiry',{values,requestId})).id,id)
    assert.equal((await pg.query("select id from applepai_ops.records where kind='enquiries'")).rows.length,1)
    const session=await call('open')
    const state=Object.fromEntries(Object.keys(seed()).map(k=>[k,[]]))
    state.shops=[{id:1,name:'Example'}]
    await call('save',{...session,state})
    assert.equal((await call('open')).state.shops[0].name,'Example')
    assert.equal((await call('open',{key:'b'.repeat(64)})).revision,0)
    await assert.rejects(call('save',{...session,state}),{status:409})
    const latest=await call('open')
    await assert.rejects(call('save',{...latest,state:{shops:[{image:'data:image/png;base64,ABC'}]}}),{status:422})
    await call('reset',latest)
    assert.equal((await call('open')).revision,0)
    const [{month}]=await summary(sql)
    await pg.exec("insert into applepai_preview.sessions(month,visitor) values('2001-01','test')")
    await pg.exec("create table applepai_preview.cleanup_jobs(token uuid primary key,expires timestamptz)")
    const token=crypto.randomUUID()
    await pg.query("insert into applepai_preview.cleanup_jobs values ($1,now()+interval '5 minutes')",[token])
    assert.equal(await cleanup(sql,crypto.randomUUID()),403)
    assert.equal(await cleanup(sql,token),204)
    assert.equal(await cleanup(sql,token),403)
    assert.deepEqual((await summary(sql)).map(m=>m.month),[month])
    await pg.exec("insert into applepai_preview.sessions(month,visitor) values('2001-01','test')")
    await purge(sql,month)
    assert.deepEqual((await summary(sql)).map(m=>m.month),['2001-01'])
    assert.equal((await pg.query("select id from applepai_ops.records where kind='enquiries'")).rows[0].id,id)
  }finally{await pg.close()}
})
