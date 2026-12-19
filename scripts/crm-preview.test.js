import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readdir, readFile } from 'node:fs/promises'
import { preview } from 'vite'

// Run after npm run build. Exercise the actual Vite fallback and built assets.
test('CRM Preview routes are independent of the business dashboards', async t => {
  const server = await preview({ preview: { host: '127.0.0.1', port: 0, open: false } })
  t.after(() => server.close())
  const origin = 'http://127.0.0.1:' + server.httpServer.address().port
  async function read(path) {
    const res = await fetch(origin + path, { headers: { Accept: 'text/html' } })
    assert.equal(res.status, 200, path)
    return res.text()
  }

  const shell = await read('/')
  const base = '/crm-preview/app/'
  const crm = await read(base)
  assert.notEqual(crm, shell)
  assert.match(crm, /connect-src 'self'/)
  assert.match(crm, /ApplePai Salon CRM Preview/)
  assert.match(crm, /id="salon-preview"/)
  const { rewrites } = JSON.parse(await readFile('vercel.json', 'utf8'))
  const nested = rewrites.findIndex(rule => rule.source === '/crm-preview/app/:path*')
  assert.ok(nested >= 0 && nested < rewrites.findIndex(rule => rule.destination === '/index.html'))
  assert.equal(rewrites[nested].destination, base + 'index.html')
  const routes = await readFile('crm-preview/src/App.tsx', 'utf8')
  const adminPaths = [...routes.matchAll(/path="\/(admin\/[^"*]+)"/g)]
  assert.ok(adminPaths.length > 20)
  for (const [, path] of adminPaths) {
    assert.equal(await read(base + path.replace(':shopId', 'demo')), crm, path)
  }
  for (const role of ['admin', 'manager', 'staff', 'client']) {
    assert.equal(await read('/crm-preview/' + role), shell)
    assert.equal(await read('/crm-preview/' + role + '?view=mobile'), shell)
  }
  const branchPages = ['booking', 'customers', 'tally', 'payments-tally', 'inventory', 'reports',
    'expenses', 'schedule', 'services', 'attendance', 'purchases', 'profile', 'settings', 'notifications']
  const clientPages = ['services', 'products', 'products/demo', 'product/demo', 'styles', 'stores', 'account',
    'account/reset-password', 'account?tab=orders', 'account?tab=appointments&booking=1', 'install']
  const staffPages = ['booking', 'in-use-products', 'expenses', 'attendance', 'profile', 'notifications']
  for (const route of [...staffPages.map(page => 'staff/' + page), 'admin', 'staff', 'manager', ...branchPages.map(page => 'manager/' + page),
    'admin/reports', ...clientPages]) {
    assert.equal(await read(base + route), crm, route)
  }
  for (const role of ['admin', 'distributor', 'partner', 'developer']) {
    assert.equal(await read('/' + role), shell)
  }
  const assets = await readdir('dist' + base + 'assets')
  for (const chunk of ['AdminDashboard', 'ManagerDashboard', 'StaffDashboard', 'HomePage']) {
    const file = assets.find(name => name.startsWith(chunk + '-') && name.endsWith('.js'))
    assert.ok(file, chunk)
    const res = await fetch(origin + base + 'assets/' + file)
    assert.match(res.headers.get('content-type'), /javascript/)
    await res.arrayBuffer()
  }
})
