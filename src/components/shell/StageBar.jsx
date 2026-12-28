import {flushSync} from 'react-dom'
import {RailButton} from './RailButton'
import { ActivityIcon } from './ActivityIcon'
import { useEffect, useState } from 'react'
import { LayoutGrid, Radio, Library, Sun, Moon, Bell, Menu, Search, MessageCircle, UserRound, Settings, X } from 'lucide-react'
import { createPortal } from 'react-dom'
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


export function SidebarTools({ notifications=[], onReadNotifications, onClearNotifications, onSearch, onSettings, currentUser, onClose }) {
  const [notificationsOpen,setNotificationsOpen]=useState(false)
  const dismiss=()=>setNotificationsOpen(false)
  return <div className="side-tools">
    <button className="icon-btn" aria-label="Search music" title="Search" onClick={()=>{onClose();onSearch()}}><Search/></button>
    <ThemeSwitch/>
              <button className="icon-btn notification-bell" aria-label="Notifications" aria-expanded={notificationsOpen} onClick={() => { onClose(); setNotificationsOpen(true); onReadNotifications?.() }}><Bell />{notifications.some(item => item.unread) && <i className="notification-unread" />}</button>
    <button className="icon-btn" title={currentUser?'Settings':'Sign in'} aria-label={currentUser?'Settings':'Sign in'} onClick={()=>{onClose();onSettings()}}><Settings/></button>
    {notificationsOpen && createPortal(<ModalShell onClose={dismiss}>
      <section className="side-activity" aria-label="Recent activity and notifications"><header><h2>Recent activity</h2>{notifications.length>0 && <button className="text-btn" onClick={onClearNotifications}>Clear all</button>}<button className="icon-btn" aria-label="Close notifications" onClick={() => setNotificationsOpen(false)}><X /></button></header>{notifications.length ? notifications.map(item => <article key={item.id}><span aria-hidden="true"><ActivityIcon category={item.category}/></span><div><strong>{item.title}</strong><p>{item.subtitle || item.message}</p></div>{item.actions?.map(action=><button key={action.label} className="text-btn" onClick={()=>{action.onClick();setNotificationsOpen(false)}}>{action.label}</button>)}{item.action && <button className="text-btn" onClick={() => { item.action.onClick(); setNotificationsOpen(false) }}>{item.action.label}</button>}</article>) : <p>No notifications yet.</p>}</section>
    </ModalShell>, document.body)}
  </div>
}

export function StageBar({view,onSearch,searchQuery,onSearchQuery,searchOpen,onHome,onNavigate,currentUser,onOpenChannel,onLogin,onOpenSidebar,onPreview,onPreviewEnd,onShortcut,pinned,loungeOpen,onToggleLounge}) {
  const section = loungeOpen ? 'lounge' : view === 'room' ? 'rooms' : view === 'playlist' ? 'library' : view
  const destinations = [
    ['home', 'Home', LayoutGrid, onHome],
    ['rooms', 'Listening rooms', Radio, () => onNavigate('rooms')],
    ['lounge', 'Public lounge', MessageCircle, onToggleLounge],
    ['library', 'Your library', Library, () => onNavigate('library')],
    ['user', currentUser ? 'Account' : 'Sign in', UserRound, currentUser ? () => onOpenChannel(currentUser) : onLogin],
  ]
  return (
    <header className="stage-bar" data-search={searchOpen}>
      <nav onPointerEnter={onPreview} onPointerLeave={onPreviewEnd} className="studio-rail" aria-label="Music">
        <RailButton icon={Menu} data-menu aria-pressed={pinned} label={pinned?'Minimize menu':'Open menu'} onClick={onOpenSidebar}/>
        <RailButton icon={Search} label="Search" onClick={()=>{onShortcut();onSearch()}}/>
        {destinations.map(([key,label,Icon,go]) => <RailButton key={key} icon={Icon} label={label} active={section===key} onClick={()=>{onShortcut();go()}}/>)}
      </nav>


      <div className="canonical-search" data-testid="canonical-search">
        <Search aria-hidden="true" />
        <input id="canonical-search-input" type="search" aria-label="Search songs, artists, moods" aria-expanded={searchOpen} aria-controls="search-command-surface" autoComplete="off" value={searchQuery} onFocus={onSearch} onClick={onSearch} onChange={event => onSearchQuery(event.target.value)} placeholder="Search music" onKeyDown={event => { if (event.key === 'ArrowDown') { event.preventDefault(); document.querySelector('#search-command-surface button')?.focus() } }} />
        {searchQuery ? <button className="icon-btn" aria-label="Clear search" onClick={() => { onSearchQuery(''); document.getElementById('canonical-search-input')?.focus() }}><X /></button> : <kbd>Ctrl K</kbd>}
      </div>
    </header>
  )
}
