import test from 'node:test'
import assert from 'node:assert/strict'
import {loadCloud,refreshCloud,uploadCloud,cloudTransaction} from '../crm-preview/src/demo/cloud.js'

test('CRM Preview catches up after missed events, retries uploads and rejects stale saves',async t=>{
  const store=new Map()
  globalThis.localStorage={getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v)}
  t.after(()=>{delete globalThis.localStorage})
  let revision=1,generation='initial',attempts=0
  t.mock.method(globalThis,'fetch',async(_,options)=>{
    const body=JSON.parse(options.body)
    if(body.op==='upload'){
      if(!attempts++)return new Response('',{status:503})
      return Response.json({secureUrl:'https://example.invalid/sample.jpg'})
    }
    if(body.op==='save')return new Response('',{status:409})
    return Response.json({revision,generation,state:{shops:[revision]}})
  })
  await loadCloud()
  assert.equal(await refreshCloud(),undefined)
  revision++
  assert.deepEqual((await refreshCloud()).tables,['shops'])
  const read=()=>cloudTransaction(['shops'],false,data=>data.shops[0],generation)
  assert.equal(await read(),2)
  await assert.rejects(cloudTransaction(['shops'],true,(_,store)=>store.put([99],'shops'),generation),{status:409})
  assert.equal(await read(),2)
  assert.ok((await uploadCloud('sample')).secureUrl)
  assert.equal(attempts,2)
  generation='reset'
  assert.equal((await refreshCloud()).reset,'reset')
})
