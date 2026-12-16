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
      .register('/sw.js')
      .catch((error) => console.warn('Offline fallback unavailable', error))
  }
}
