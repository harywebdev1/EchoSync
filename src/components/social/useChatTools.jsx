import {createPortal} from 'react-dom'
import {useEffect,useRef,useState} from 'react'
import {Search, Bell, BellOff, X} from 'lucide-react'
import {ModalShell} from '../modals/ModalShell'
import {isMuted,toggleMute} from '../../lib/chatSound'

export function useChatTools(actions,roomId,open,messages,ref){
  const [task,setTask]=useState(null)
  const [query,setQuery]=useState('')
  const [busy,setBusy]=useState(false)
  const [failed,setFailed]=useState(false)
  const [muted,setMuted]=useState(()=>isMuted(roomId))
  const previous=useRef(null)
  const touch=useRef(null)
  const release=useRef(null)
  useEffect(()=>()=>release.current?.(),[roomId,open])
  function micGesture(start,cancel,finish) {
    return {
      onPointerDown(event) {
        if(event.pointerType!=='touch' || !event.isPrimary)return
        const {clientX,clientY,pointerId}=event
        const started=performance.now()
        const move=e=>{
          if(e.pointerId!==pointerId)return
          if(clientX-e.clientX>64){cleanup();cancel()}
          else if(clientY-e.clientY>50)cleanup()
        }
        const end=e=>{
          if(e.pointerId!==pointerId)return
          cleanup()
          if(e.type==='pointercancel')cancel()
          else if(performance.now()-started>650)finish(false)
        }
        function cleanup(){
          window.removeEventListener('pointermove',move)
          window.removeEventListener('pointerup',end)
          window.removeEventListener('pointercancel',end)
          release.current=null
        }
        release.current?.()
        release.current=cleanup
        window.addEventListener('pointermove',move)
        window.addEventListener('pointerup',end)
        window.addEventListener('pointercancel',end)
        event.preventDefault()
        start()
      },
      onClick:e=>{if(e.nativeEvent.pointerType!=='touch')start()}
    }
  }
  function recordGesture(cancel) {
    return {
      onTouchStart:e=>{touch.current=e.touches.length===1?e.touches[0]:null},
      onTouchCancel:()=>{touch.current=null},
      onTouchEnd:e=>{
        const start=touch.current,end=e.changedTouches[0]
        touch.current=null
        if(start && end && start.clientX-end.clientX>65 && Math.abs(start.clientY-end.clientY)<40)cancel()
      }
    }
  }
  useEffect(()=>{
    setMuted(isMuted(roomId))
    setTask(null)
    setQuery('')
    setFailed(false)
  },[roomId,open])
  function close(){
    if(!busy){setTask(null);setFailed(false)}
  }
  function start(kind,message){
    setFailed(false)
    setTask({kind,message,text:message?.text||'',id:actions.forwardId()})
  }
  const target=roomId?null:actions.room?.id
  const limit=(task?.kind==='forward'?target:roomId)?500:1000
  async function submit(e){
    e.preventDefault()
    if(busy || !task.text.trim() || task.text.length>limit)return
    setBusy(true)
    try {
      const ok=task.kind==='edit'?await actions.edit(task.message,task.text,roomId):await actions.forward(task.text,target,task.id)
      if(!ok)throw new Error()
      setTask(null)
    }catch{setFailed(true)}finally{setBusy(false)}
  }
  const tools=<button className="icon-btn" aria-label="Search chat" onClick={()=>start('search')}><Search size={17}/></button>
  const results=query.trim()?messages.filter(m=>!m.system && [m.text,m.authorHandle,m.userName].some(v=>v?.toLowerCase().includes(query.trim().toLowerCase()))).reverse():[]
  const modal=task && <ModalShell onClose={close} size="chat-tools">
    <div className="chat-tools-content">
      <header><h2>{task.kind==='search'?'Search chat':task.kind==='edit'?'Edit message':'Forward message'}</h2>
        {task.kind==='search' && <button className="icon-btn" aria-label={muted?'Unmute chat':'Mute chat'} onClick={()=>setMuted(toggleMute(roomId))}>{muted?<BellOff/>:<Bell/>}</button>}
        <button className="icon-btn" aria-label="Close message tools" disabled={busy} onClick={close}><X/></button>
      </header>
      {task.kind==='search'?<>
        <input type="search" aria-label="Find messages" placeholder="Message or sender" value={query} onChange={e=>setQuery(e.target.value)}/>
        <div className="chat-results" data-lenis-prevent>
          {query.trim() && !results.length && <p>No matching messages</p>}
          {results.map(m=><button key={m.id} onClick={()=>{
            close()
            requestAnimationFrame(()=>{
              const node=ref.current?.querySelector('[data-'+(roomId?'msg':'lounge')+'-id="'+CSS.escape(m.id)+'"]')
              node?.scrollIntoView({block:'center',behavior:'instant'})
              previous.current?.cancel()
              if(node && !matchMedia('(prefers-reduced-motion: reduce)').matches)previous.current=node.animate([{backgroundColor:'rgba(87,128,255,.32)'},{backgroundColor:'transparent'}],{duration:1600})
            })
          }}><strong>{m.userName||m.authorHandle||'Listener'} · {m.time}</strong><span>{m.text||'Voice note'}</span></button>)}
        </div>
      </>:<form onSubmit={submit}>
        {task.kind==='forward' && <strong>To {roomId?'Public Lounge · visible to everyone':actions.room?.name}</strong>}
        <textarea aria-label="Message text" rows={4} maxLength={limit} disabled={busy} value={task.text} onChange={e=>setTask({...task,text:e.target.value})}/>
        {task.text.length>limit && <p>Shorten to {limit} characters to send.</p>}
        {failed && <p role="alert">Could not save. Check your connection or reopen the message.</p>}
        <button className="primary-btn" disabled={busy||!task.text.trim()||task.text.length>limit}>{busy?'Saving…':task.kind==='edit'?'Save changes':'Forward'}</button>
      </form>}
    </div>
  </ModalShell>
  function menu(message,mine){
    if(message.type==='voice'||message.type==='song'||!message.text)return {}
    return {onEdit:mine&&!actions.sendStates[message.id]?()=>start('edit',message):null,
      onForward:roomId||target?()=>start('forward',message):null}
  }
  function status(message){
    const state=actions.sendStates[message.id]
    if(state==='failed')return <button className="text-btn" onClick={()=>actions.retry(message,roomId)}>Retry send</button>
    return state==='sending'?<small>Sending…</small>:null
  }
  return {micGesture,recordGesture,tools,modal:modal && createPortal(modal,document.querySelector('.app')||document.body),menu,status}
}
