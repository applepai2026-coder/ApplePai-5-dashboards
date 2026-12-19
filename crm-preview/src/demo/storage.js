import {gallery} from './cloud.js'
// Keep legacy caches isolated from the five host apps and from earlier demos.
let epoch
export function scopeStorage(generation) {
  epoch = generation
  if(gallery)return
  for (const storage of [window.localStorage, window.sessionStorage]) {
    for (let i = storage.length - 1; i >= 0; i--) {
      const k = storage.key(i)
      if (k?.startsWith('salon-demo:') && !k.startsWith('salon-demo:' + epoch + ':'))
        storage.removeItem(k)
    }
  }
}
function cache(kind) {
  const key = (k) => 'salon-demo:' + epoch + ':' + k
  return {
    getItem: (k) => window[kind].getItem(key(k)),
    setItem: (k, v) => window[kind].setItem(key(k), v),
    removeItem: (k) => window[kind].removeItem(key(k)),
  }
}
export const local = cache('localStorage')
export const session = cache('sessionStorage')

export const generation = () => epoch
