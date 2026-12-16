import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, existsSync } from 'node:fs'
import { routing } from '../src/routing.js'

const roles = ['public', 'admin', 'partner', 'developer', 'distributor']
const hosts = Object.fromEntries(roles.map(role => [role, role + '-example.vercel.app']))
const preview = 'https://example-branch-123.vercel.app'

for (const role of roles) {
  const path = role === 'public' ? '/' : '/' + role
  test(role + ' uses its own PWA on shared and dedicated hosts', () => {
    const manifest = JSON.parse(readFileSync('public/apps/' + role + '/app.webmanifest'))
    assert.equal(manifest.id, path)
    assert.equal(manifest.start_url, path)
    assert.equal(manifest.scope, path)
    for (const icon of manifest.icons) assert.ok(existsSync('public/apps/' + role + '/' + icon.src))
    for (const config of [{}, hosts, {public: hosts.public}]) {
      const url = new URL(preview + path + '?install=1')
      const routes = routing(url, config)
      assert.equal(routes.app, role)
      assert.equal(routes.canonical(url), url.href)
      assert.equal(routes.appUrl('/login'), preview + '/login')
    }
    const root = new URL('https://' + hosts[role])
    const routes = routing(root, hosts)
    assert.equal(routes.app, role)
    assert.equal(routes.canonical(root), root.origin + path)
    assert.equal(routes.appUrl('/admin/users'), 'https://' + hosts.admin + '/admin/users')
    assert.equal(routes.appUrl('/'), 'https://' + hosts.public + '/')
  })
}

test('legacy paths preserve queries and fragments', () => {
  const url = new URL(preview + '/Distributors/assignments?q=1#today')
  assert.equal(routing(url).canonical(url), preview + '/distributor/assignments?q=1#today')
})

test('localhost and custom domains keep subdomains', () => {
  assert.equal(routing(new URL('http://localhost:5173'), hosts).appUrl('/partner'), 'http://partner.localhost:5173/partner')
  assert.equal(routing(new URL('https://admin.example.com')).appUrl('/developer'), 'https://developer.example.com/developer')
})
