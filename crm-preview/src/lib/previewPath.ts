// Match BrowserRouter's basename when checking the role outside React.
export function crmPathname() {
  const { pathname } = window.location;
  const base = import.meta.env.BASE_URL.replace(/\/$/, '');
  return pathname === base ? '/' : pathname.startsWith(base + '/') ? pathname.slice(base.length) : pathname;
}
