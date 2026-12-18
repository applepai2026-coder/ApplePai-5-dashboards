import { useRef, type PointerEvent } from 'react'

// Only the grip captures a gesture. Fields and scrollable lists keep native behaviour.
export function ManagerSheetGrip() {
  const drag = useRef<{ id: number; start: number; time: number; sheet: HTMLElement } | null>(null)
  function release(event: PointerEvent<HTMLDivElement>, cancelled = false) {
    const current = drag.current
    if (!current || event.pointerId !== current.id) return
    drag.current = null
    const { sheet, start, time } = current
    const distance = event.clientY - start
    sheet.removeAttribute('data-moving')
    sheet.style.removeProperty('--pull')
    if (cancelled || distance < 56 || (distance < Math.min(160, sheet.clientHeight * .28) &&
      distance / Math.max(1, event.timeStamp - time) < .65)) return
    // Use the existing close path, including any controlled onOpenChange guards.
    sheet.querySelector<HTMLButtonElement>(':scope > button[data-sheet-close]')?.click()
  }
  return <div className="managerGrip" aria-hidden="true"
    onPointerDown={event => {
      const sheet = event.currentTarget.parentElement
      if (!sheet || !event.isPrimary || event.button !== 0 || drag.current) return
      event.currentTarget.setPointerCapture(event.pointerId)
      sheet.setAttribute('data-moving', '')
      drag.current = { id: event.pointerId, start: event.clientY, time: event.timeStamp, sheet }
    }}
    onPointerMove={event => {
      const current = drag.current
      if (current?.id !== event.pointerId) return
      current.sheet.style.setProperty('--pull', Math.max(0, event.clientY - current.start) + 'px')
    }}
    onPointerUp={event => release(event)}
    onPointerCancel={event => release(event, true)}
    onLostPointerCapture={event => release(event, true)}
  />
}
