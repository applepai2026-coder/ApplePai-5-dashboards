// React 19 callback refs measure only the rows that another sticky row sits below.
function rowOffset(property, header = false) {
  return node => {
    const parent = node.parentElement
    const measure = () => {
      const style = getComputedStyle(node)
      const bottom = style.position === 'sticky'
        ? node.offsetHeight + (header ? parseFloat(style.top) || 0 : 0) : 0
      parent.style.setProperty(property, bottom + 'px')
    }
    const observer = new ResizeObserver(measure)
    observer.observe(node)
    window.addEventListener('resize', measure)
    measure()
    return () => {
      observer.disconnect()
      window.removeEventListener('resize', measure)
      parent.style.removeProperty(property)
    }
  }
}

export const headerOffset = rowOffset('--tabs-start', true)
export const periodOffset = rowOffset('--period-height')
export const modesOffset = rowOffset('--modes-height')
