import { useRef } from 'react'

// Only the artwork is a drag handle. Leave the rest of each row scrollable.
export function useQueueDrag(onMove, enabled) {
  const drag = useRef(null)
  function finish(event, commit) {
    const item = drag.current
    if (!item || item.pointer !== event.pointerId) return
    drag.current = null
    item.row.style.removeProperty('translate')
    item.row.removeAttribute('data-dragging')
    item.target?.removeAttribute('data-drop')
    if (!item.moved) return
    // Suppress the click synthesized on release without swallowing keyboard clicks.
    const suppress = click => {
      if (click.detail) {
        click.preventDefault()
        click.stopPropagation()
      }
    }
    item.row.addEventListener('click', suppress, { capture: true, once: true })
    setTimeout(() => item.row.removeEventListener('click', suppress, true), 350)
    if (!commit || !enabled || !item.target || !item.row.isConnected || !item.target.isConnected) return
    const from = Number(item.row.dataset.queueIndex)
    const to = Number(item.target.dataset.queueIndex)
    if (from !== to) onMove(from, to - from)
  }
  return {
    onPointerDown(event) {
      if (!enabled || !event.isPrimary || event.button !== 0 || !event.target.closest('[data-queue-index] > button:first-child')) return
      const row = event.target.closest('[data-queue-index]')
      drag.current = { row, pointer: event.pointerId, y: event.clientY }
    },
    onPointerMove(event) {
      const item = drag.current
      if (!item || item.pointer !== event.pointerId) return
      const dy = event.clientY - item.y
      if (!item.moved && Math.abs(dy) < 7) return
      if (!item.moved) {
        item.row.setPointerCapture(event.pointerId)
        item.row.dataset.dragging = 'true'
        item.moved = true
      }
      item.target?.removeAttribute('data-drop')
      item.target = null
      for (const row of event.currentTarget.querySelectorAll('[data-queue-index]')) {
        if (row === item.row) continue
        const rect = row.getBoundingClientRect()
        if (event.clientY < rect.top || event.clientY > rect.bottom) continue
        item.target = row
        row.dataset.drop = dy > 0 ? 'after' : 'before'
        break
      }
      item.row.style.translate = '0px ' + dy + 'px'
    },
    onPointerUp: event => finish(event, true),
    onPointerCancel: event => finish(event, false),
    onLostPointerCapture: event => { if (event.target === drag.current?.row) finish(event, false) },
  }
}
