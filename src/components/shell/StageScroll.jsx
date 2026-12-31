import { useEffect, useLayoutEffect, useRef, useImperativeHandle } from 'react'

export function StageScroll({ view, children, scrollRef }) {
  const viewport = useRef(null)
  const scroller = useRef(null)
  useImperativeHandle(scrollRef, () => ({
    toTop() {
      if (scroller.current) scroller.current.scrollTo(0, { force: true })
      else viewport.current.scrollTo({ top: 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' })
    },
  }), [])
  useLayoutEffect(() => {
    if (scroller.current) scroller.current.scrollTo(0, { immediate: true, force: true })
    else viewport.current.scrollTo({ top: 0, behavior: 'instant' })
  }, [view])
  useEffect(() => {
    const wrapper = viewport.current
    const media = matchMedia('(min-width: 961px) and (hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)')
    let version = 0
    const clear = () => {
      version++
      scroller.current?.destroy()
      scroller.current = null
    }
    const sync = async () => {
      clear()
      if (!media.matches) return
      const current = version
      const module = await import('locomotive-scroll').catch(() => null)
      if (!module || current !== version) return
      scroller.current = new module.default({
        lenisOptions: {
          wrapper,
          content: wrapper.firstElementChild,
          smoothWheel: true,
          syncTouch: false,
          virtualScroll: ({deltaX,deltaY}) => Math.abs(deltaX) <= Math.abs(deltaY),
          lerp: 0.14,
          allowNestedScroll: true,
          prevent: (node) => node.matches?.('input,textarea,select,[role=slider]'),
        },
      })
    }
    sync()
    media.addEventListener('change', sync)
    return () => {
      clear()
      media.removeEventListener('change', sync)
    }
  }, [])
  return (
    <div className="stage-scroll" ref={viewport}>
      <div className="stage-content">{children}</div>
    </div>
  )
}
