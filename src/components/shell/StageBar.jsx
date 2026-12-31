import { alertsEnabled,toggleAlerts,chatSoundsEnabled, setChatSounds } from '../../lib/chatSound.js'
import {flushSync} from 'react-dom'
import {RailButton} from './RailButton'
import { ActivityIcon } from './ActivityIcon'
import { useEffect, useState } from 'react'
import { LayoutGrid, Radio, Library, Sun, Moon, Bell, Menu, Search, MessageCircle, MessagesSquare, UserRound, Settings, Volume2, VolumeX, X } from 'lucide-react'

import { ModalShell } from '../modals/ModalShell.jsx'

function ThemeSwitch() {
  const [light, setLight] = useState(() => {
    try { return localStorage.getItem('echosync.theme') === 'light' }
    catch { return false }
  })
  useEffect(() => {
    document.documentElement.dataset.theme = light ? 'light' : 'dark'
  }, [light])
  const label = light ? 'Switch to dark theme' : 'Switch to light theme'
  return <button className="icon-btn theme-switch" aria-label={label} title={label} onClick={() => {
    const change = () => {
      document.documentElement.dataset.theme = light ? 'dark' : 'light'
      setLight(!light)
    }
    if (document.startViewTransition && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      document.startViewTransition(() => flushSync(change))
    } else change()
    try { localStorage.setItem('echosync.theme', light ? 'dark' : 'light') }
    catch { /* Theme stays available in this tab when storage is disabled. */ }
  }}>{light ? <Moon /> : <Sun />}</button>
}



export function SidebarTools({onSettings,currentUser}) {
  return <div className="side-tools">
    <ThemeSwitch/>
    <button className="icon-btn" title={currentUser?'Settings':'Sign in'} aria-label={currentUser?'Settings':'Sign in'} onClick={onSettings}><Settings/></button>
  </div>
}

export function ActivityDialog({notifications,onClear,onClose}){
  const [alerts,setAlerts]=useState(alertsEnabled)
  const [blocked,setBlocked]=useState(false)
  const [sounds,setSounds]=useState(chatSoundsEnabled)
  return <ModalShell onClose={onClose} size="activity-sheet">
    <section className="side-activity" aria-label="Recent activity and notifications">
      <header><h2>Recent activity</h2>
        {notifications.length>0 && <button className="text-btn" onClick={onClear}>Clear all</button>}
        <button className="icon-btn" aria-label="Close notifications" onClick={onClose}><X/></button>
      </header>
      <button className="text-btn chat-sound-toggle" aria-pressed={sounds} onClick={()=>{setChatSounds(!sounds);setSounds(!sounds)}}>
        {sounds?<Volume2 size={16}/>:<VolumeX size={16}/>} Room & mention sounds
      </button>
      {window.Notification && <button className="text-btn chat-sound-toggle" aria-pressed={alerts} onClick={async()=>{
        try {const next=await toggleAlerts();setAlerts(next);setBlocked(!alerts&&!next)} catch {setBlocked(true)}
      }}><Bell size={16}/>{blocked?'Check browser permissions':alerts?'Browser alerts on':'Enable browser alerts'}</button>}
      <div className="activity-list" data-lenis-prevent>
        {notifications.length ? notifications.map(item=><article key={item.id}>
          <span aria-hidden="true"><ActivityIcon category={item.category}/></span>
          <div><strong>{item.title}</strong><p>{item.subtitle || item.message}</p>
            <time dateTime={new Date(item.createdAt).toISOString()}>{new Date(item.createdAt).toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'})}</time>
            {(item.actions || (item.action?[item.action]:[])).map(action=><button key={action.label} className="text-btn" onClick={()=>{onClose();action.onClick()}}>{action.label}</button>)}
          </div>
        </article>): <p>No notifications yet.</p>}
      </div>
    </section>
  </ModalShell>
}

export function StageBar({inRoom,chatOpen,onRoomChat,onNotifications,unread,roomUnread,loungeUnread,view,onSearch,onHome,onNavigate,currentUser,onOpenChannel,onLogin,onOpenSidebar,onPreview,onPreviewEnd,onShortcut,pinned,loungeOpen,onToggleLounge}) {
  const section = loungeOpen ? 'lounge' : view === 'room' ? 'rooms' : view === 'playlist' ? 'library' : view
  const destinations = [
    ['home', 'Home', LayoutGrid, onHome],
    ['rooms', 'Listening rooms', Radio, () => onNavigate('rooms')],
    ...(inRoom ? [['chat','Room chat',MessagesSquare,onRoomChat]] : []),
    ['lounge', 'Public lounge', MessageCircle, onToggleLounge],
    ['library', 'Your library', Library, () => onNavigate('library')],
    ['user', currentUser ? 'Account' : 'Sign in', UserRound, currentUser ? () => onOpenChannel(currentUser) : onLogin],
  ]
  return (
    <header className="stage-bar" data-search="false">
      <nav onPointerEnter={onPreview} onPointerLeave={onPreviewEnd} className="studio-rail" aria-label="Music">
        <RailButton icon={Menu} data-menu aria-pressed={pinned} label={pinned?'Minimize menu':'Open menu'} onClick={onOpenSidebar}/>
        <RailButton icon={Search} label="Search" onClick={()=>{onShortcut();onSearch()}}/>
        {destinations.map(([key,label,Icon,go]) => <RailButton key={key} icon={Icon} label={label} badge={key==='chat'?roomUnread:key==='lounge'?loungeUnread:0} active={key==='chat'?chatOpen:section===key && !chatOpen} onClick={()=>{onShortcut();go()}}/>)}
        <RailButton icon={Bell} label="Notifications" badge={unread} onClick={onNotifications}/>
      </nav>


    </header>
  )
}
