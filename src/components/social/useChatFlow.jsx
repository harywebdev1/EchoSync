import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { ChevronDown } from 'lucide-react'

export function followsAuthor(messages,index) {
  const current=messages[index], prior=messages[index-1]
  if (!prior || prior.system || !current.author || prior.author!==current.author) return false
  const interval=Number(current.createdAt)-Number(prior.createdAt)
  return interval>=0 && interval<120000
}

export function useChatFlow(ref, conversation, messages, viewer, typing, input) {
  const follow = useRef(true)
  const previous = useRef(null)
  const gesture = useRef(null)
  const [away,setAway] = useState(false)
  const [count,setCount] = useState(0)
  const last = messages.at(-1)

  function latest() {
    const node = ref.current
    if (!node) return
    node.scrollTop = node.scrollHeight
    follow.current = true
    setAway(false)
    setCount(0)
  }
  useLayoutEffect(()=>{
    const before = previous.current
    previous.current = { conversation, id:last?.id }
    if (!conversation) return
    const added = before?.id !== last?.id && last
    if (before?.conversation !== conversation || follow.current || (added && last.author === viewer)) latest()
    else if (added && messages.some(item=>item.id===before.id)) setCount(n=>n+1)
  },[conversation,last?.id,typing,viewer])
  function scroll(event) {
    const node = event.currentTarget
    const near = node.scrollHeight - node.clientHeight - node.scrollTop < 52
    if (near === follow.current) return
    follow.current = near
    setAway(!near)
    if (near) setCount(0)
  }

  function reset(){
    const g = gesture.current
    if (!g) return
    clearTimeout(g.timer)
    g.node.style.removeProperty('translate')
    delete g.node.dataset.swiping
    gesture.current = null
  }
  useEffect(()=>reset,[conversation])
  function bubble(reply) {
    const respond = () => {
      reply()
      input.current?.focus({preventScroll:true})
    }
    return {
      onDoubleClick(e) { if (!e.target.closest('button,a,input') && !window.getSelection()?.toString()) respond() },
      onContextMenu(e) {
        if (e.target.closest('button,a,input')) return
        e.preventDefault()
        if (!gesture.current?.held) e.currentTarget.querySelector('.message-chevron')?.click()
        reset()
      },
      onTouchStart(e) {
        reset()
        if(e.touches.length!==1 || e.target.closest('button,a,input,audio,[role=slider]')) return
        const node=e.currentTarget
        const point=e.touches[0]
        const g={node,x:point.clientX,y:point.clientY}
        gesture.current=g
        g.timer=setTimeout(()=>{
          g.held=true
          node.querySelector('.message-chevron')?.click()
        },460)
      },
      onTouchMove(e) {
        const g=gesture.current
        if(!g || g.held) return
        if(e.touches.length!==1) return reset()
        const dx=e.touches[0].clientX-g.x, dy=e.touches[0].clientY-g.y
        if(Math.max(Math.abs(dx),Math.abs(dy))<8 && !g.drag) return
        clearTimeout(g.timer)
        if(!g.drag && (dx<0 || Math.abs(dy)>dx)) return reset()
        g.drag=true
        g.ready=dx>=55
        g.node.dataset.swiping=g.ready?'ready':'moving'
        g.node.style.translate=Math.min(64,Math.max(0,dx)*.8)+'px 0'
      },
      onTouchCancel:reset,
      onTouchEnd(){
        const ready=gesture.current?.ready
        reset()
        if(ready) respond()
      }
    }
  }
  const jump=away && <div className="chat-jump"><button className="icon-btn" aria-label="Jump to latest message" onClick={latest}><ChevronDown/>{count>0 && <b>{count}</b>}</button></div>
  return {scroll,bubble,jump}
}
