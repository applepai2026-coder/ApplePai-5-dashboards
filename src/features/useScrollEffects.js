import { useEffect } from 'react'
import './landing.css'

export function useScrollEffects() {
  useEffect(() => {
    const root = document.querySelector('.landing')
    const motion = window.matchMedia('(prefers-reduced-motion: no-preference)')
    const targets = root.querySelectorAll('section > .pair, .gridList article, .why > div, .why li, .tiles > article, .tour, .quote, #faq > div, .enquiryForm')
    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue
        entry.target.classList.add('arrived')
        observer.unobserve(entry.target)
      }
    }, {rootMargin:'0px 0px 60px 0px'})
    for (const target of targets) {
      target.classList.add('revealPanel')
      observer.observe(target)
    }
    function tilt(event) {
      if (!motion.matches || event.pointerType !== 'mouse') return
      const card = event.currentTarget
      const rect = card.getBoundingClientRect()
      const x = (event.clientX - rect.left) / rect.width - 0.5
      const y = (event.clientY - rect.top) / rect.height - 0.5
      card.style.setProperty('--turn', x * 8 + 'deg')
      card.style.setProperty('--lean', -y * 7 + 'deg')
    }
    function reset(event) {
      event.currentTarget.style.removeProperty('--turn')
      event.currentTarget.style.removeProperty('--lean')
    }
    const cards = root.querySelectorAll('.photo, .pair > .canvas')
    for (const card of cards) {
      card.addEventListener('pointermove',tilt)
      card.addEventListener('pointerleave',reset)
    }
    return () => {
      observer.disconnect()
      for (const card of cards) {
        card.removeEventListener('pointermove',tilt)
        card.removeEventListener('pointerleave',reset)
      }
    }
  },[])
}
