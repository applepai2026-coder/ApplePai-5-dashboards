import { ready, subscribe, transaction } from './demo/database.js'
import { scopeStorage, local } from './demo/storage.js'
import { identities } from './demo/seed.js'
import { getPortalAuthScope } from './lib/portalAuthStorage'

async function start() {
  const epoch = await ready()
  subscribe(({ reset, opened, tables }) => {
    if (reset && reset !== epoch) window.location.reload()
    if (opened && opened !== epoch)
      void transaction([], false, (t) => t.generation).then((id) => {
        if (id !== epoch) window.location.reload()
      })
    if (tables?.includes('shops')) window.dispatchEvent(new Event('saloniq_shop_updated'))
    if (tables?.includes('appointments')) window.dispatchEvent(new Event('saloniq_appointment_updated'))
    if (tables?.includes('store_orders')) window.dispatchEvent(new Event('saloniq_order_status_updated'))
  })
  scopeStorage(epoch)
  // Initialize branch and staff filters before providers mount, including the
  // very first visit from a deep link. Role verification still runs at mount.
  const role = getPortalAuthScope()
  if (role !== 'public') {
    const actor = await transaction(
      ['profiles', 'staff_members'],
      false,
      (t) => {
        const profile = t.profiles.find((r) => r.id === identities[role])
        const employee = t.staff_members.find((s) => s.profile_user_id === profile.id)
        return {
          role: profile.role,
          shopId: profile.shop_id,
          userName: profile.user_name,
          staffId: employee?.id,
          staffName: employee?.name,
        }
      },
      epoch,
    )
    local.setItem('applepai:' + role + ':user', JSON.stringify(actor))
  }
  await import('./bootstrap')
}
start().catch((error) => {
  console.error('CRM Preview initialization failed', error)
  const root = document.getElementById('root')!
  root.setAttribute('role', 'alert')
  root.textContent = 'The demo could not open. Check your connection and allow browser storage for this site and retry. '
  const button = document.createElement('button')
  button.textContent = 'Retry'
  button.onclick = () => window.location.reload()
  root.append(button)
})
