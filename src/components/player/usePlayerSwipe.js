import { useRef } from 'react'

// Move only the player surface. Never intercept scrolling outside the gesture area.
export function usePlayerSwipe({ onNext, onPrev, up, down, sheet, mobileOnly }) {
  const gesture = useRef(null)
  function finish(event, cancelled = false) {
    const start = gesture.current
    gesture.current = null
    if (!start) return
    const { node, axis } = start
    if (start.offset) {
      node.style.removeProperty('translate')
      node.animate([{ translate: start.offset }, { translate: '0px 0px' }], {
        duration: 260, easing: 'cubic-bezier(.18,.85,.28,1)',
      })
    }
    if (cancelled || event.touches.length || !axis) return
    const end = event.changedTouches[0]
    const delta = axis === 'x' ? end.clientX - start.x : end.clientY - start.y
    const distance = Math.abs(delta)
    const speed = distance / Math.max(1, event.timeStamp - start.time)
    if (distance < 56 && !(distance >= 32 && speed > 0.55)) return
    const action = axis === 'x' ? (delta < 0 ? onNext : onPrev) : (delta < 0 ? up : down)
    action?.()
  }
  return {
    onTouchStart(event) {
      finish(event, true)
      if (mobileOnly && !matchMedia("(max-width: 768px)").matches) return
      if (event.touches.length !== 1 || event.target.closest('.mini-next,.mini-play,.fp-seek-step')) return
      const point = event.touches[0]
      gesture.current = {
        x: point.clientX, y: point.clientY, time: event.timeStamp,
        node: sheet?.current || event.currentTarget,
        motion: !matchMedia('(prefers-reduced-motion: reduce)').matches,
      }
    },
    onTouchMove(event) {
      const start = gesture.current
      if (!start) return
      if (event.touches.length !== 1) return finish(event, true)
      const dx = event.touches[0].clientX - start.x
      const dy = event.touches[0].clientY - start.y
      if (!start.axis) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) < 9) return
        if (Math.abs(dx) > Math.abs(dy) * 1.25) start.axis = 'x'
        else if (Math.abs(dy) > Math.abs(dx) * 1.25) start.axis = 'y'
        else return
      }
      const horizontal = start.axis === 'x'
      const delta = horizontal ? dx : dy
      const action = horizontal ? (dx < 0 ? onNext : onPrev) : (dy < 0 ? up : down)
      if (!start.motion) return
      const limit = sheet ? 240 : 76
      const shift = action ? limit * Math.tanh(delta / limit) : 0
      start.offset = horizontal ? shift + 'px 0px' : '0px ' + shift + 'px'
      start.node.style.translate = start.offset
    },
    onTouchCancel: event => finish(event, true),
    onTouchEnd: event => finish(event),
  }
}

export function useDrawerSwipe(onClose) {
  const ref = useRef(null)
  const header = usePlayerSwipe({ down: onClose, sheet: ref, mobileOnly: true })
  return { ref, header }
}
