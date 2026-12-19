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
  const response=await fetch('/api/public',{method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({op,key:key(),generation:snapshot?.generation,revision:snapshot?.revision,...extra})})
  if(!response.ok)throw Error(({409:'Preview changed or expired. Reload this tab.',413:'Preview full. Reset the demo to continue.',429:'Too many demo requests. Please try again later.'})[response.status]||'Could not save the demo. Check your connection and retry.')
  return response.json()
}
export async function loadCloud(reset=false){
  snapshot=await api('open')
  if(reset)snapshot=await api('reset')
  if(!snapshot.revision)snapshot.state=seed()
  return snapshot.generation
}
export const uploadCloud=file=>api('upload',{file})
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
  const task=queue.then(execute)
  queue=task.catch(()=>{})
  return task
}
