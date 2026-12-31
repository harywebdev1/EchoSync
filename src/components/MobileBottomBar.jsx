import { RailButton } from './shell/RailButton'
import { usePlayerSwipe } from './player/usePlayerSwipe'
import {
  Menu,
  LayoutGrid,
  Library,
  MessageCircle,
  Pause,
  Play,
  Radio,
  RefreshCw,
  Bell, Search,
  SkipForward,
} from 'lucide-react'
import { Cover } from './Cover'
import { usePlaybackProgress } from '../state/playbackStore'

export function MobileMiniPlayer({
  track,
  isPlaying,
  playbackStopped,
  buffering,
  duration,
  liked,
  onTogglePlay,
  onLike,
  onNext,
  onPrev,
  canControl,
  onOpenFull,
}) {
  const swipe = usePlayerSwipe({ onNext: canControl ? onNext : undefined, onPrev, up: onOpenFull })
  const progress = usePlaybackProgress()
  if (!track?.id || track.id === 'empty') return null
  const total = duration || track?.duration || 0
  const pct = total ? Math.min(100, Math.max(0, (progress / total) * 100)) : 0
  return (
    <div {...swipe} className="mobile-mini" data-testid="mobile-mini-player">
      <button type="button" className="mini-art" onClick={onOpenFull} aria-label="Open full player">
        <Cover key={track.id} track={track} size="" playing={isPlaying} />
      </button>
      <button
        type="button"
        className="mini-copy"
        aria-label={`Open full player for ${track.title || 'current track'}`}
        onClick={onOpenFull}
      >
        <strong>{track.title || 'Nothing playing'}</strong>
        <span>{playbackStopped ? 'Playback paused · Retry' : track.artist || 'EchoSync'}</span>
      </button>
      <button
        type="button"
        className="mini-play"
        onClick={onTogglePlay}
        aria-label={playbackStopped ? 'Retry playback' : buffering ? 'Buffering' : isPlaying ? 'Pause' : 'Play'}
      >
        {buffering ? <RefreshCw className="spin" /> : isPlaying ? <Pause /> : <Play />}
      </button>
      <button type="button" className="mini-next" onClick={onNext} aria-label="Next track">
        <SkipForward />
      </button>
      <span className="mini-progress" aria-hidden="true">
        <i style={{ width: `${pct}%` }} />
      </span>
    </div>
  )
}

export function MobileBottomBar({
  view,
  inRoom,
  chatOpen,
  loungeOpen,
  unreadLoungeCount = 0,
  unreadRoomCount = 0,
  onMenu, onSearch,
  onNavigate,
  onNotifications, unread,
  onChat,
  onLounge,
}) {
  const socialOpen = loungeOpen || (inRoom && chatOpen)
  const section = socialOpen ? 'social' : view === 'room' ? 'rooms' : view === 'playlist' ? 'library' : view
  return (
    <nav className="mobile-nav mobile-bottom-bar" aria-label="Primary">
      <RailButton icon={Menu} label="Open navigation" data-menu onClick={onMenu} />
      <RailButton icon={Search} label="Search" onClick={onSearch} />
      <RailButton icon={LayoutGrid} label="Home" active={section === 'home'} onClick={() => onNavigate('home')} />
      <RailButton icon={Radio} label="Rooms" active={section === 'rooms'} onClick={() => onNavigate('rooms')} />
      <RailButton
        icon={MessageCircle}
        label={inRoom ? 'Room chat' : 'Public lounge'}
        active={socialOpen}
        badge={inRoom ? unreadRoomCount : unreadLoungeCount}
        onClick={inRoom ? onChat : onLounge}
        data-testid="lounge-mobile-btn"
      />
      <RailButton icon={Library} label="Library" active={section === 'library'} onClick={() => onNavigate('library')} />
      <RailButton icon={Bell} label="Notifications" badge={unread} onClick={onNotifications} />
    </nav>
  )
}
