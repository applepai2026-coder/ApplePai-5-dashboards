import Home, { PublicLayout } from './features/Home'
import { pages, NotFound } from './features/Public'
import './public.css'
import '@fontsource-variable/inter'
import './components/adl.css'
import './features/showroom.css'
import { MotionConfig } from 'motion/react'

import Auth, { screens } from './features/Auth'

import { PageBoundary } from './features/PageBoundary'
import { useEffect } from 'react'
import { Navigate, Routes, Route, useLocation, useNavigationType } from 'react-router-dom'
const positions = new Map()
export default function Website() {
  const navigation = useNavigationType()
  const { pathname, hash, key } = useLocation()
  useEffect(() => {
    if (navigation === 'POP' && positions.has(key))
      window.scrollTo({ top: positions.get(key), behavior: 'instant' })
    else if (hash) document.getElementById(hash.slice(1))?.scrollIntoView({ block: 'start' })
    document.title =
      (screens[pathname]?.title ||
        pages[pathname]?.[0] ||
        (pathname === '/' ? 'Salon management software' : 'Page not found')) +
      ' | ' +
      (JSON.parse(sessionStorage.getItem('applepai-admin-v1') || '{}').settings?.site || 'ApplePai')
    const tag=document.createElement('link')
    const indexable=pathname==='/'||Object.hasOwn(pages,pathname)
    tag.rel='canonical'
    tag.href='https://applepai2026.vercel.app'+pathname
    const robots=document.createElement('meta')
    robots.name='robots'
    robots.content='noindex, nofollow'
    document.head.append(indexable?tag:robots)
    const remember = () => positions.set(key, window.scrollY)
    window.addEventListener('scroll', remember, { passive: true })
    return () => {tag.remove();robots.remove();window.removeEventListener('scroll', remember)}
  }, [pathname, hash, key, navigation])
  return (
    <MotionConfig
      reducedMotion="user"
      transition={{ type: 'spring', stiffness: 400, damping: 34, mass: 0.85 }}
    >
      <div className="adl">
        <Routes>
          <Route
            element={
              <PageBoundary key={pathname}>
                <PublicLayout />
              </PageBoundary>
            }
          >
            <Route path="/" element={localStorage.getItem('applepai-owner')?<Navigate replace to="/owner"/>:<Home />} />
            {Object.entries(pages).map(([url, [, Page]]) => (
              <Route key={url} path={url} element={<Page key={url} />} />
            ))}
            <Route path="*" element={<NotFound />} />
          </Route>
          {Object.keys(screens).map((path) => (
            <Route key={path} path={path} element={<Auth key={path} path={path} />} />
          ))}
        </Routes>
      </div>
    </MotionConfig>
  )
}
