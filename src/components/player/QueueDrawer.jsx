import { useDrawerSwipe } from '../player/usePlayerSwipe'
import { useQueueDrag } from './useQueueDrag'
import { UniversalTrackRow } from '../ui/UniversalTrackRow.jsx'
import { RoomVote } from '../social/RoomSocialControls.jsx'
import { memo } from 'react'
import { AudioLines, ChevronDown, ChevronUp, ListMusic, Shuffle, Trash2, X } from 'lucide-react'
import { Cover } from '../Cover'
import { ArtistLinks } from '../ArtistLinks.jsx'

export const QueueDrawer = memo(function QueueDrawer({
  open = true,
  room = null,
  queue,
  currentIndex,
  track,
  isPlaying,
  onClose,
  onPlayIndex,
  onMove,
  onOpenArtist,
  onRemove,
  onClear,
  onShuffle,
}) {
  const drag = useQueueDrag(onMove, !room)
  const upcoming = queue
    .map((item, index) => ({ item, index }))
    .filter(({ index }) => index > currentIndex)
  const drawer = useDrawerSwipe(onClose)
  return (
    <aside ref={drawer.ref} hidden={!open} style={!open ? { display: 'none' } : undefined} className={`${open ? 'social ' : ''}solo-queue-drawer mobile-open`} data-testid="solo-queue-drawer" aria-label="Up Next queue">
      <div className="social-top" {...drawer.header}>
        <div className="social-tabs">
          <span className="social-tab active"><ListMusic /> Up Next</span>
        </div>
        <button className="icon-btn social-close" onClick={onClose} aria-label="Close queue">
          <X />
        </button>
      </div>
      <div className="queue-drawer-head">
        <div>
          <span className="eyebrow"><span className="seg" /> PLAYBACK</span>
          <h3>Up Next</h3>
          <p>{queue.length ? `${queue.length} track${queue.length === 1 ? '' : 's'} in your listening session` : 'Your queue is empty'}</p>
        </div>
        {!room && <div className="queue-drawer-actions">
          <button className="text-btn" onClick={onShuffle} disabled={!queue.length}>
            <Shuffle size={12} /> Shuffle queue
          </button>
          <button className="text-btn queue-clear-btn" onClick={onClear} disabled={!queue.length}>
            <Trash2 size={12} /> Clear queue
          </button>
        </div>}
      </div>

      <div className="queue-now-card" data-testid="queue-now-playing">
        <Cover track={track} size="cover-size-sm" playing={isPlaying} />
        <div>
          <span className="queue-now-label"><AudioLines /> Now playing</span>
          <strong>{track?.title || 'Nothing playing'}</strong>
          <ArtistLinks track={track} onOpenArtist={onOpenArtist} fallback="EchoSync" />
        </div>
      </div>

      <div className="queue-drawer-list" {...drag}>
        <div className="queue-drawer-list-head">
          <span>Up next in queue</span>
          <b>{upcoming.length}</b>
        </div>
        {upcoming.length === 0 ? (
          <div className="queue-empty queue-drawer-empty">
            <span className="empty-icon"><ListMusic /></span>
            <strong>No tracks waiting</strong>
            <p>Add songs from Search to build what plays next.</p>
          </div>
        ) : upcoming.map(({ item, index }) => (
          <UniversalTrackRow key={item.id+'-'+index} data-queue-index={room ? undefined : index} className="queue-drawer-row" data-testid="queue-drawer-row" track={item} onPlay={()=>onPlayIndex(index)} onOpenArtist={onOpenArtist} actions={room?<RoomVote room={room} trackId={item.id} title={item.title}/>:<><button className="icon-btn" disabled={index<=currentIndex+1} title="Move up" aria-label={'Move '+item.title+' up'} onClick={()=>onMove(index,-1)}><ChevronUp/></button><button className="icon-btn" disabled={index>=queue.length-1} title="Move down" aria-label={'Move '+item.title+' down'} onClick={()=>onMove(index,1)}><ChevronDown/></button><button className="icon-btn queue-drawer-remove" title="Remove from queue" aria-label={'Remove '+item.title+' from queue'} onClick={()=>onRemove(index)}><X/></button></>}/>
        ))}
      </div>
    </aside>
  )
})
