import {gallery,online,cloudTransaction,loadCloud,refreshCloud} from './cloud.js'
import { day, seed } from './seed.js'

const name = gallery?'applepai-gallery-v2':'applepai-salon-preview-v2'
const bus =
  typeof window !== 'undefined' && 'BroadcastChannel' in window ? new BroadcastChannel(name) : null
const listeners = new Set()
export function subscribe(fn) {
  listeners.add(fn)
  return () => listeners.delete(fn)
}
function deliver(event) {
  for (const fn of listeners) fn(event)
}
let pending
function syncCloud(){
  if(!online||document.hidden||navigator.onLine===false)return
  clearTimeout(pending)
  pending=setTimeout(async()=>{
    try{
      const event=await refreshCloud()
      if(event)deliver(event)
    }catch{ /* Retry on the next signal, focus or reconnect. */ }
  },160)
}
function receive(event){
  if(online&&event.tables)syncCloud()
  else deliver(event)
}
if(bus)bus.onmessage=e=>receive(e.data)
if(typeof window!=='undefined'&&!bus)window.addEventListener('storage',e=>{
  if(e.key===name&&e.newValue)receive(JSON.parse(e.newValue))
})
if(online){
  window.addEventListener('online',syncCloud)
  window.addEventListener('pageshow',syncCloud)
  document.addEventListener('visibilitychange',syncCloud)
}
function publish(event) {
  if (bus) bus.postMessage(event)
  else if (typeof window !== 'undefined')
    localStorage.setItem(name, JSON.stringify({ ...event, nonce: crypto.randomUUID() }))
  deliver(event)
}

let connection
function open() {
  if (!connection)
    connection = new Promise((resolve, reject) => {
      const req = indexedDB.open(name, 1)
      req.onupgradeneeded = () => req.result.createObjectStore('tables')
      req.onsuccess = () => resolve(req.result)
      req.onerror = () => reject(req.error)
    })
  return connection
}

// One IndexedDB transaction per operation. Reads are scoped to the requested
// tables. Mutations run synchronously against a fresh snapshot under the IDB
// write lock and resolve only after the transaction commits.
export async function transaction(keys, write, run, generation) {
  if(online)return cloudTransaction(keys,write,run,generation)
  const db = await open()
  return new Promise((resolve, reject) => {
    const tx = db.transaction('tables', write ? 'readwrite' : 'readonly')
    const store = tx.objectStore('tables')
    let value, failure
    tx.onabort = () => reject(failure || tx.error || new Error('The demo could not be saved.'))
    tx.oncomplete = () => resolve(value)
    const data = {}
    const reads = keys ? [...new Set(['generation', ...keys])] : null
    const request = reads ? null : store.getAllKeys()
    if (request) request.onsuccess = () => load(request.result)
    else load(reads)
    function load(list) {
      let remaining = list.length
      if (!remaining) return finish()
      for (const key of list) {
        const req = store.get(key)
        req.onsuccess = () => {
          data[key] = req.result ?? []
          if (--remaining === 0) finish()
        }
      }
    }
    function finish() {
      try {
        if (generation && generation !== data.generation)
          throw new Error('Demo reset in another tab. Reload this preview.')
        value = run(data, store)
        if (value?.then) throw new Error('Async operations cannot run inside a demo transaction.')
      } catch (error) {
        failure = error
        tx.abort()
      }
    }
  })
}
function initialize(store) {
  const epoch = crypto.randomUUID()
  store.clear()
  for (const [key, rows] of Object.entries(seed())) store.put(rows, key)
  store.put(epoch, 'generation')
  store.put(day(), 'seedDate')
  store.put(false, 'edited')
  return epoch
}
export function ready() {
  if(online)return loadCloud()
  return transaction(['seedDate', 'edited'], true, (data, store) => {
    if (typeof data.generation !== 'string') return initialize(store)
    // Keep untouched samples current without replacing a visitor's edits.
    if (data.edited === false && data.seedDate !== day()) return initialize(store)
    return data.generation
  }).then((epoch) => {
    publish({ opened: epoch })
    return epoch
  })
}
export async function reset() {
  const epoch = online ? await loadCloud(true) : await transaction([], true, (_, store) => initialize(store))
  publish({ reset: epoch })
  return epoch
}
export async function mutate(keys, generation, fn) {
  const changed = new Set()
  const result = await transaction(
    keys,
    true,
    (tables, store) => {
      const touch = (...names) => names.forEach((name) => changed.add(name))
      const output = fn(tables, touch)
      if (changed.size) store.put(true, 'edited')
      for (const key of changed) store.put(tables[key], key)
      return output
    },
    generation,
  )
  if (changed.size) publish({ tables: [...changed], generation })
  return result
}
