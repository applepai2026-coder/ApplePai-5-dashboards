import { useEffect, useState, useRef, type ReactNode } from 'react'
import useEmblaCarousel from 'embla-carousel-react'
import { ChevronLeft, ChevronRight, Pause, Play } from 'lucide-react'
import type { HeroBanner } from '@/contexts/HeroBannersContext'
import { optimizedSalonImageUrl } from '@/services/cloudinaryUrl'

const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches

export function SalonSlides({ banners, desktop }: { banners: HeroBanner[]; desktop: boolean }) {
  const [viewport, api] = useEmblaCarousel({ loop: true, duration: 28, breakpoints: {
    '(prefers-reduced-motion: reduce)': { duration: 0 }
  } })
  const [index, setIndex] = useState(0)
  const [paused, setPaused] = useState(() => reduced() || new URLSearchParams(location.search).has("thumbnail"))
  const [dragging, setDragging] = useState(false)
  const [visible, setVisible] = useState(false)
  const root = useRef<HTMLElement>(null)
  const count = banners.length
  useEffect(() => {
    if (!api || !root.current) return
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting))
    observer.observe(root.current)
    const sync = () => setIndex(api.selectedScrollSnap())
    const start = () => setDragging(true)
    const end = () => setDragging(false)
    sync()
    api.on('select', sync).on('reInit', sync).on('pointerDown', start).on('pointerUp', end)
    return () => {
      observer.disconnect()
      api.off('select', sync).off('reInit', sync).off('pointerDown', start).off('pointerUp', end)
    }
  }, [api])
  useEffect(() => {
    if (!api || paused || dragging || !visible || count < 2) return
    const timer = window.setInterval(() => api.scrollNext(), 5000)
    return () => window.clearInterval(timer)
  }, [api, count, index, paused, dragging, visible])
  if (!count) return null
  return <section data-client-hero ref={root} aria-label="Salon highlights" aria-roledescription="carousel"
    className={desktop ? 'salonSlides studioSlides' : 'salonSlides'}
    onKeyDown={e => {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return
      e.preventDefault()
      if (e.key === 'ArrowLeft') api?.scrollPrev()
      else api?.scrollNext()
    }}>
    <div ref={viewport} className="salonViewport">
      <div className="salonTrack">
        {banners.map((b,i) => <picture key={b.id} aria-hidden={index !== i}>
          {b.mobileSrc && <source media="(max-width:767px)" sizes="100vw"
            srcSet={[480,640,960].map(w => optimizedSalonImageUrl(b.mobileSrc || '', w) + ' ' + w + 'w').join(', ')} />}
          <img src={optimizedSalonImageUrl(b.src,1440)}
            srcSet={[640,960,1440,1920].map(w => optimizedSalonImageUrl(b.src,w) + ' ' + w + 'w').join(', ')}
            sizes="(min-width:1024px) 50vw, 100vw" draggable={false}
            alt={b.headline || b.title || 'ApplePai Salon Banner ' + (i + 1)}
            loading={i === 0 ? 'eager' : 'lazy'} fetchPriority={i === 0 ? 'high' : 'auto'} decoding="async" />
        </picture>)}
      </div>
    </div>
    {count > 1 && <div className="salonControls">
      <button aria-label="Previous Slide" onClick={() => api?.scrollPrev()}><ChevronLeft size={17}/></button>
      {banners.map((b,i) => <button key={b.id} className="salonDot" aria-current={i === index || undefined}
        aria-label={'Go to slide ' + (i + 1)} onClick={() => api?.scrollTo(i)} />)}
      <button aria-label="Next Slide" onClick={() => api?.scrollNext()}><ChevronRight size={17}/></button>
      <button aria-label={paused ? 'Play slideshow' : 'Pause slideshow'} onClick={() => setPaused(!paused)}>
        {paused ? <Play size={14}/> : <Pause size={14}/>}
      </button>
    </div>}
  </section>
}

export function BestsellerRail({ children, count }: { children: ReactNode; count: number }) {
  const rail = useRef<HTMLDivElement>(null)
  const [edges, setEdges] = useState({ start: true, end: true })
  useEffect(() => {
    const el = rail.current
    if (!el) return
    const sync = () => setEdges({start: el.scrollLeft < 2, end: el.scrollWidth - el.clientWidth - el.scrollLeft < 2})
    const observer = new ResizeObserver(sync)
    observer.observe(el)
    el.addEventListener('scroll', sync)
    return () => { observer.disconnect(); el.removeEventListener('scroll', sync) }
  }, [count])
  function move(direction: number) {
    const el = rail.current
    if (el?.children[1]) el.scrollBy({left: direction * (el.children[1].getBoundingClientRect().left - el.children[0].getBoundingClientRect().left), behavior: reduced() ? 'instant' : 'smooth'})
  }
  return <>
    <div ref={rail} className="salonRail grid grid-cols-2 lg:grid-rows-2 gap-2 sm:gap-2.5 mt-2 flex-1 lg:min-h-0">{children}</div>
    {count > 1 && !(edges.start && edges.end) && <div className="railControls">
      <button aria-label="Previous bestseller" disabled={edges.start} onClick={() => move(-1)}><ChevronLeft size={18}/></button>
      <button aria-label="Next bestseller" disabled={edges.end} onClick={() => move(1)}><ChevronRight size={18}/></button>
    </div>}
  </>
}
