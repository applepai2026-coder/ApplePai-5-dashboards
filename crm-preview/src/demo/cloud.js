import {seed} from './seed.js'

export const gallery=typeof window!=='undefined'&&new URLSearchParams(location.search).has('gallery')
export const online=typeof window!=='undefined'&&!gallery
let snapshot, queue=Promise.resolve()
function key(){
  const name='applepai-preview-key'
  if(!localStorage.getItem(name))localStorage.setItem(name,Array.from(crypto.getRandomValues(new Uint8Array(32)),n=>n.toString(16).padStart(2,'0')).join(''))
  return localStorage.getItem(name)
}
async function api(op,extra={}){
  const body=JSON.stringify({op,key:key(),generation:snapshot?.generation,revision:snapshot?.revision,...extra})
  for(let attempt=0;;attempt++){
    try{
      const response=await fetch('/api/public',{method:'POST',headers:{'Content-Type':'application/json'},body,signal:AbortSignal.timeout(28000)})
      if(response.ok)return await response.json()
      throw Object.assign(Error(({409:'Preview changed or expired. Reload this tab.',413:'Preview full. Reset the demo to continue.',429:'Too many demo requests. Please try again later.'})[response.status]||'Could not save the demo. Check your connection and retry.'),{status:response.status})
    }catch(error){
      if(attempt||!['open','upload'].includes(op)||error.status<500)throw error
      await new Promise(resolve=>setTimeout(resolve,650))
    }
  }
}
export async function loadCloud(reset=false){
  snapshot=await api('open')
  if(reset)snapshot=await api('reset')
  if(!snapshot.revision)snapshot.state=seed()
  return snapshot.generation
}
/**
 * @template T
 * @param {() => Promise<T>} run
 * @returns {Promise<T>}
 */
function enqueue(run){
  const task=queue.then(run)
  queue=task.catch(()=>{})
  return task
}
export const uploadCloud=file=>enqueue(()=>api('upload',{file}))
export function refreshCloud(){
  return enqueue(async()=>{
    if(!snapshot)return
    const latest=await api('open')
    if(latest.generation!==snapshot.generation)return {reset:latest.generation}
    if(latest.revision<=snapshot.revision)return
    snapshot=latest
    return {generation:latest.generation,tables:Object.keys(latest.state)}
  })
}
export async function cloudTransaction(keys,write,run,generation){
  const execute=async()=>{
    if(generation&&snapshot.generation!==generation)throw Error('Demo reset. Reload this tab.')
    const data={generation:snapshot.generation}, patch={}
    for(const k of keys||Object.keys(snapshot.state))data[k]=structuredClone(snapshot.state[k]??[])
    const result=run(data,{put:(rows,k)=>{if(k!=='edited')patch[k]=rows}})
    if(write&&Object.keys(patch).length){
      const state=snapshot.revision?patch:{...snapshot.state,...patch}
      const saved=await api('save',{state})
      Object.assign(snapshot.state,structuredClone(patch))
      snapshot.revision=saved.revision
    }
    return result
  }
  return enqueue(execute)
}
