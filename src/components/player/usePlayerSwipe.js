import { useRef } from 'react'

// Lock to the dominant axis. Ignore multi-touch and leave buttons tappable.
export function usePlayerSwipe({ onNext, onPrev, up, down }) {
  const start = useRef(null)
  return {
    onTouchStart(e) {
      start.current = e.touches.length === 1 ? e.touches[0] : null
    },
    onTouchCancel() {
      start.current = null
    },
    onTouchEnd(e) {
      const from = start.current
      start.current = null
      if (!from || e.touches.length) return
      const to = e.changedTouches[0]
      const dx = to.clientX - from.clientX
      const dy = to.clientY - from.clientY
      if (Math.abs(dx) > Math.max(54, Math.abs(dy) * 1.4)) (dx < 0 ? onNext : onPrev)?.()
      if (Math.abs(dy) > Math.max(54, Math.abs(dx) * 1.4)) (dy < 0 ? up : down)?.()
    },
  }
}
