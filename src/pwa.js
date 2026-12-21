import { routing } from './routing'

const routes = routing(location, {
  public: import.meta.env.VITE_PUBLIC_HOST,
  admin: import.meta.env.VITE_ADMIN_HOST,
  partner: import.meta.env.VITE_PARTNER_HOST,
  developer: import.meta.env.VITE_DEVELOPER_HOST,
  distributor: import.meta.env.VITE_DISTRIBUTOR_HOST,
})
export const { app, appUrl } = routes
export const names = {
  public: 'ApplePai',
  admin: 'Admin',
  distributor: 'Distributor',
  partner: 'Partner',
  developer: 'Developer',
}
export function redirectApp() {
  const target = routes.canonical(location)
  // Reload across app identities so the browser reads the correct install metadata.
  if (target !== location.href || (routes.single && routes.roleFor(location.pathname) !== app)) {
    location.replace(target)
    return true
  }
  return false
}

export let promptEvent
window.addEventListener('beforeinstallprompt', (event) => {
  event.preventDefault()
  promptEvent = event
  window.dispatchEvent(new Event('applepai-ready'))
})
export async function install() {
  const event = promptEvent
  promptEvent = null
  if (!event) return
  await event.prompt()
  return (await event.userChoice).outcome
}
window.addEventListener('appinstalled', () => {
  promptEvent = null
})

if (!redirectApp()) {
  const folder = '/apps/' + app + '/'
  for (const [rel, file] of [
    ['manifest', 'app.webmanifest'],
    ['apple-touch-icon', '180.png'],
  ]) {
    const tag = document.createElement('link')
    tag.rel = rel
    tag.href = folder + file
    document.head.append(tag)
  }
  document.querySelector('meta[name="apple-mobile-web-app-title"]').content = names[app]
  if ('serviceWorker' in navigator && window.isSecureContext) {
    navigator.serviceWorker
      .register('/sw.js',{updateViaCache:'none'})
      .then(reg=>{
        let accepted=false,shown=false,last=Date.now()
        function offer(){
          if(!reg.waiting||!navigator.serviceWorker.controller||shown)return
          shown=true
          const panel=document.createElement('aside')
          panel.setAttribute('aria-label','ApplePai update')
          panel.style.cssText='position:fixed;bottom:calc(88px + env(safe-area-inset-bottom));right:12px;max-width:calc(100% - 24px);background:#21194a;color:white;padding:12px 16px;border-radius:18px;box-shadow:0 8px 32px #0003;z-index:10000;font:14px system-ui'
          panel.textContent='Update available. Save your work first. '
          for(const label of ['Reload','Later']){
            const button=document.createElement('button')
            button.textContent=label
            button.style.cssText='padding:10px;color:white;font-weight:600;cursor:pointer'
            button.onclick=()=>{
              panel.remove()
              if(label==='Later')return
              if(!reg.waiting)return location.reload()
              accepted=true
              reg.waiting.postMessage('apply-update')
            }
            panel.append(button)
          }
          document.body.append(panel)
        }
        navigator.serviceWorker.addEventListener('controllerchange',()=>{if(accepted)location.reload()})
        reg.addEventListener('updatefound',()=>{
          const worker=reg.installing
          worker?.addEventListener('statechange',()=>{if(worker.state==='installed')setTimeout(offer,0)})
        })
        document.addEventListener('visibilitychange',()=>{
          if(!document.hidden&&Date.now()-last>3600000){last=Date.now();reg.update().catch(()=>{})}
        })
        offer()
      })
      .catch((error) => console.warn('Offline fallback unavailable', error))
  }
}
