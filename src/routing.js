const roles = ['admin', 'distributor', 'partner', 'developer']

function roleFor(pathname) {
  const first = pathname.split('/')[1].toLowerCase()
  if (first === 'distributors') return 'distributor'
  return roles.includes(first) ? first : 'public'
}

export function routing(current, hosts = {}) {
  const { hostname } = current
  const vercel = hostname.endsWith('.vercel.app')
  // Only link to explicitly assigned aliases. Preview URLs must stay isolated.
  const dedicated = vercel && ['public', ...roles].every(key =>
    /^[a-z0-9-]+\.vercel\.app$/.test(hosts[key])
  ) && new Set(Object.values(hosts)).size === 5 && Object.values(hosts).includes(hostname)
  const single = vercel && !dedicated
  const base = ['127.0.0.1', '[::1]'].includes(hostname) ? 'localhost'
    : hostname.replace(/^(admin|distributor|partner|developer|www)\./i, '')
  const publicHost = !vercel && base !== 'localhost' && hosts.public && !hosts.public.endsWith('.vercel.app')
    ? hosts.public : base
  const hostFor = role => {
    if (single) return hostname
    if (dedicated) return hosts[role]
    return role === 'public' ? publicHost : role + '.' + publicHost
  }
  const app = single ? roleFor(current.pathname)
    : roles.find(role => hostFor(role) === hostname) || 'public'

  function appUrl(path) {
    const url = new URL(current.origin + path)
    const role = roleFor(url.pathname)
    if (role !== 'public') url.pathname = url.pathname.replace(/^\/[^/]+/, '/' + role)
    url.hostname = hostFor(role)
    return url.href
  }

  function canonical(url) {
    const path = !single && url.pathname === '/' && app !== 'public' ? '/' + app : url.pathname
    return appUrl(path + url.search + url.hash)
  }
  return { app, appUrl, canonical, single, roleFor }
}
