import { redirectApp } from './pwa'
import { InstallDialog, InstallPage } from './components/Install'
import { createRoot } from 'react-dom/client'
import { lazy, Suspense, useEffect, useState } from 'react'
import { BrowserRouter, Routes, Route, useLocation, useNavigationType } from 'react-router-dom'
import '@fontsource-variable/dm-sans'
import '@fontsource/instrument-serif/latin-400.css'
import '@fontsource/instrument-serif/latin-400-italic.css'
import './styles.css'
import '@fontsource-variable/inter'
import './components/adl.css'
import './components/finish.css'
import { useUI } from './store'
import { PageBoundary } from './features/PageBoundary'
const Owner=lazy(()=>import('./features/Owner'))
const Checkout=lazy(()=>import('./features/Checkout'))
const Website = lazy(() => import('./Website'))
const Distributor = lazy(() => import('./features/distributor/Distributor'))
const Partner = lazy(() => import('./features/partner/Partner'))
const Admin = lazy(() => import('./features/admin/Admin'))
const Developer = lazy(() => import('./features/developer/Developer'))
const CRMPreview = lazy(() => import('./features/CRMPreview'))

function Loading() {
  return (
    <div className="adlLoading" role="status" aria-label="Loading workspace">
      <i />
      <i />
      <i />
      <i />
    </div>
  )
}
function Connection() {
  const [offline, set] = useState(!navigator.onLine)
  useEffect(() => {
    const update = () => set(!navigator.onLine)
    window.addEventListener('online', update)
    window.addEventListener('offline', update)
    return () => {
      window.removeEventListener('online', update)
      window.removeEventListener('offline', update)
    }
  }, [])
  return offline ? (
    <div className="adlOffline" role="status">
      Offline · Local preview only
    </div>
  ) : null
}
const Business = lazy(() => import('./features/BusinessAccess.jsx'))
function Dashboard({role,children}) {
  return <PageBoundary><Suspense fallback={<Loading />}><Business key={role} role={role}>{children}</Business></Suspense></PageBoundary>
}
function App() {
  const navType = useNavigationType()
  const dark = useUI((state) => state.dark)
  const { pathname, hash, key, state } = useLocation()
  useEffect(() => {
    document.documentElement.dataset.theme = dark ? 'dark' : 'light'
  }, [dark])
  useEffect(() => {
    if (redirectApp()) return
    if (pathname === '/install') document.title = 'Install ApplePai'
    if (!hash && navType !== 'POP' && !state?.preserveAdminScroll) window.scrollTo({ top: 0, behavior: 'instant' })
    if (/^\/admin(\/|$)/i.test(pathname)) document.title = 'Admin | ApplePai'
    else if (/^\/developer(\/|$)/i.test(pathname)) document.title = 'Developer | ApplePai'
    else if (/^\/partner(\/|$)/i.test(pathname)) document.title = 'Marketing Partner | ApplePai'
  }, [pathname, hash, key])
  return (
    <>
      <Connection />
      {!pathname.startsWith('/crm-preview') && <InstallDialog />}
      <Routes>
        <Route path="/owner" element={<PageBoundary><Suspense fallback={<Loading/>}><Owner/></Suspense></PageBoundary>}/>
        <Route path="/pay" element={<Suspense fallback={<p>Opening ApplePai…</p>}><Checkout/></Suspense>}/>
        <Route path="/crm-preview/:role?" element={
          <PageBoundary>
            <Suspense fallback={<Loading />}><CRMPreview /></Suspense>
          </PageBoundary>
        } />
        <Route path="/install" element={<InstallPage />} />
        <Route
          path="/admin/:page?/:focus?"
          element={
            <PageBoundary>
              <Suspense fallback={<Loading />}>
                <Dashboard role="Admin"><Admin /></Dashboard>
              </Suspense>
            </PageBoundary>
          }
        />
        <Route
          path="/developer/:section?/:id?/:tab?"
          element={
            <Dashboard role="Developer">
              <Developer />
            </Dashboard>
          }
        />
        <Route
          path="/partner/:section?"
          element={
            <Dashboard role="Partner">
              <Partner />
            </Dashboard>
          }
        />
        <Route
          path="/distributor/:section?"
          element={
            <Dashboard role="Distributor">
              <Distributor />
            </Dashboard>
          }
        />
        <Route
          path="*"
          element={
            <PageBoundary>
              <Suspense
                fallback={
                  <div role="status" aria-label="Loading website" className="siteLoading">
                    <i />
                    <i />
                    <i />
                  </div>
                }
              >
                <Website />
              </Suspense>
            </PageBoundary>
          }
        />
      </Routes>
    </>
  )
}

createRoot(document.getElementById('root')).render(
  <BrowserRouter>
    <App />
  </BrowserRouter>,
)
