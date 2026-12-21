// Never cache account pages, API responses or financial data.
const offline = '/offline.html'
const cacheKey = 'applepai-offline-v2'
self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(cacheKey).then((cache) => cache.add(offline)))
})
self.addEventListener('activate', (event) => {
  event.waitUntil((async()=>{
    for(const key of await caches.keys())if(key.startsWith('applepai-offline-')&&key!==cacheKey)await caches.delete(key)
    await self.clients.claim()
  })())
})
self.addEventListener('message',event=>{
  if(event.data==='apply-update')event.waitUntil(self.skipWaiting())
})
self.addEventListener('fetch', (event) => {
  if (event.request.method!=='GET'||new URL(event.request.url).pathname.startsWith('/api/'))return
  if (event.request.mode !== 'navigate' || new URL(event.request.url).origin !== self.location.origin)
    return
  event.respondWith(fetch(event.request).catch(() => caches.match(offline)))
})
