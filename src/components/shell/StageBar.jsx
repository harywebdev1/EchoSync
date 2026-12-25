import {flushSync} from 'react-dom'
import {RailButton} from './RailButton'
import { ActivityIcon } from './ActivityIcon'
import { useEffect, useRef, useState } from 'react'
import { AudioLines, LayoutGrid, Radio, Library, Sun, Moon, Bell, Menu, Search, Globe2, MessageCircle, UserRound, Settings, X } from 'lucide-react'
import { Avatar } from '../Avatar'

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

export function StageBar({
  notifications = [], onReadNotifications, onClearNotifications,
  room,
  view,
  inRoom,
  onSearch,
  searchQuery, onSearchQuery, searchOpen,
  onToggleChat,
  chatOpen,
  unreadCount,
  onHome, onNavigate,
  currentUser,
  onOpenProfile,
  onOpenChannel,
  onLogin,
  onSignUp,
  onOpenSidebar, onPreview, onPreviewEnd, pinned,
  loungeOpen,
  unreadLoungeCount,
  onToggleLounge,
}) {
  useEffect(() => {
    if (searchOpen) document.getElementById('canonical-search-input')?.focus()
  }, [searchOpen, view])
  const [notificationsOpen, setNotificationsOpen] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const menuRef = useRef(null)
  useEffect(() => {
    if (!menuOpen) return undefined
    const onPointer = (event) => {
      if (!menuRef.current?.contains(event.target)) setMenuOpen(false)
    }
    const onKey = (event) => { if (event.key === 'Escape') setMenuOpen(false) }
    document.addEventListener('pointerdown', onPointer)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onPointer)
      document.removeEventListener('keydown', onKey)
    }
  }, [menuOpen])
  useEffect(() => { if (!currentUser) setMenuOpen(false) }, [currentUser])
  useEffect(()=>{
    if(!notificationsOpen)return
    const dismiss=e=>{if(e.key==='Escape')setNotificationsOpen(false)}
    document.addEventListener('keydown',dismiss)
    return ()=>document.removeEventListener('keydown',dismiss)
  },[notificationsOpen])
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
      <button className="studio-mark" aria-label="EchoSync Home" onClick={onHome}><AudioLines /></button>
      <nav inert={searchOpen || undefined} className="studio-links" aria-label="Music">
        {destinations.map(([key,label,,go]) => <button key={key} aria-current={section === key ? 'page' : undefined} onClick={go}>{label}</button>)}
      </nav>
      <nav onPointerEnter={onPreview} onPointerLeave={onPreviewEnd} className="studio-rail" aria-label="Shortcuts">
        <RailButton icon={Menu} data-menu aria-pressed={pinned} label={pinned?'Minimize menu':'Open menu'} onClick={onOpenSidebar}/>
        <RailButton icon={Search} label="Search" onClick={onSearch}/>
        {destinations.map(([key,label,Icon,go]) => <RailButton key={key} icon={Icon} label={label} active={section===key} onClick={go}/>)}
      </nav>


      <div className="canonical-search" data-testid="canonical-search">
        <Search aria-hidden="true" />
        <input id="canonical-search-input" type="search" aria-label="Search songs, artists, moods" aria-expanded={searchOpen} aria-controls="search-command-surface" autoComplete="off" value={searchQuery} onFocus={onSearch} onClick={onSearch} onChange={event => onSearchQuery(event.target.value)} placeholder="Search music" onKeyDown={event => { if (event.key === 'ArrowDown') { event.preventDefault(); document.querySelector('#search-command-surface button')?.focus() } }} />
        {searchQuery ? <button className="icon-btn" aria-label="Clear search" onClick={() => { onSearchQuery(''); document.getElementById('canonical-search-input')?.focus() }}><X /></button> : <kbd>Ctrl K</kbd>}
      </div>
      <div className="stage-actions">
        <ThemeSwitch />
        <div className="notification-bell-wrap">
          <button className="icon-btn notification-bell" aria-label="Notifications" aria-expanded={notificationsOpen} onClick={() => { setNotificationsOpen(value => !value); onReadNotifications?.() }}><Bell />{notifications.some(item => item.unread) && <i className="notification-unread" />}</button>
          {notificationsOpen && <><button className="notification-scrim" aria-label="Close notifications" onClick={() => setNotificationsOpen(false)} /><section className="notification-popover" aria-label="Recent activity and notifications"><header><strong>Recent activity</strong>{notifications.length>0 && <button className="text-btn" onClick={onClearNotifications}>Clear all</button>}<button className="icon-btn" aria-label="Close notifications" onClick={() => setNotificationsOpen(false)}><X /></button></header>{notifications.length ? notifications.map(item => <article key={item.id}><span aria-hidden="true"><ActivityIcon category={item.category}/></span><div><strong>{item.title}</strong><p>{item.subtitle || item.message}</p></div>{item.actions?.map(action=><button key={action.label} className="text-btn" onClick={()=>{action.onClick();setNotificationsOpen(false)}}>{action.label}</button>)}{item.action && <button className="text-btn" onClick={() => { item.action.onClick(); setNotificationsOpen(false) }}>{item.action.label}</button>}</article>) : <p>No notifications yet.</p>}</section></>}
        </div>
        {!currentUser && (
          <div className="guest-actions">
            <button className="text-btn guest-login" onClick={onLogin}>Log in</button>
            <button className="primary-btn guest-signup" onClick={onSignUp}>Sign up</button>
          </div>
        )}
        <div className="account-menu-wrap" ref={menuRef}>
          <button
            className="icon-btn account-mobile"
            onClick={() => (currentUser ? setMenuOpen((value) => !value) : onOpenProfile())}
            aria-label={currentUser ? 'Account and profile' : 'Log in or sign up'}
            aria-haspopup={currentUser ? 'menu' : undefined}
            aria-expanded={currentUser ? menuOpen : undefined}
          >
            {currentUser ? <Avatar member={currentUser} /> : <UserRound />}
          </button>
          {currentUser && menuOpen && (
            <div className="account-menu" role="menu">
              <span className="account-menu-label">@{currentUser.handle || 'listener'}</span>
              <button type="button" role="menuitem" onClick={() => { setMenuOpen(false); onOpenChannel?.(currentUser) }}>
                <UserRound /> View channel
              </button>
              <button type="button" role="menuitem" onClick={() => { setMenuOpen(false); onOpenProfile() }}>
                <Settings /> Settings
              </button>
            </div>
          )}
        </div>
        <button
          className={`lounge-header-btn ${loungeOpen ? 'active' : ''}`}
          onClick={onToggleLounge}
          aria-label={unreadLoungeCount ? `Open Public Lounge, ${unreadLoungeCount} unread messages` : 'Open Public Lounge'}
          aria-pressed={loungeOpen}
          data-testid="lounge-header-btn"
        >
          <Globe2 />
          <span>Lounge</span>
          <i className="lounge-online-dot" />
          {unreadLoungeCount > 0 && (
            <b className="lounge-header-unread" data-testid="lounge-header-unread">
              {unreadLoungeCount > 99 ? '99+' : unreadLoungeCount}
            </b>
          )}
        </button>
        {inRoom && view === 'room' && (
          <button
            className={`icon-btn chat-desktop-toggle ${chatOpen ? 'active' : ''}`}
            onClick={onToggleChat}
            aria-label={unreadCount ? `Toggle room chat, ${unreadCount} unread messages` : 'Toggle room chat'}
          >
            <MessageCircle />
            <span className="chat-toggle-label">Chat</span>
            {!chatOpen && unreadCount > 0 && (
              <span className="chat-unread-badge" data-testid="chat-toggle-unread">
                {unreadCount > 99 ? '99+' : unreadCount}
              </span>
            )}
          </button>
        )}
      </div>
    </header>
  )
}
