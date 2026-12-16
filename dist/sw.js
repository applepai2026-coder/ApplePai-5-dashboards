// Never cache account pages, API responses or financial data.
const offline = '/offline.html'
const cacheKey = 'applepai-offline-v1'
self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(cacheKey).then((cache) => cache.add(offline)))
})
self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim())
})
self.addEventListener('fetch', (event) => {
  if (event.request.mode !== 'navigate' || new URL(event.request.url).origin !== self.location.origin)
    return
  event.respondWith(fetch(event.request).catch(() => caches.match(offline)))
})
