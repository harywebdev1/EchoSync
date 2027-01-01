import { RoomVote } from '../social/RoomSocialControls.jsx'
import { recommendationVideoId } from '../../core/musicEligibility.js'
import { useQueueDrag } from './useQueueDrag'
import {usePlayerSwipe} from './usePlayerSwipe'
import { ListStart, RotateCcw, RotateCw, ArrowUp, ArrowDown, X as RemoveIcon } from 'lucide-react'
import { fetchYtRadio, fetchYtArtist } from '../../lib/appServices.js'
import { UniversalTrackRow } from '../ui/UniversalTrackRow.jsx'
import { useEffect, useRef, useState } from 'react'
import {
  Heart,
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Volume2,
  Volume1,
  VolumeX,
  ChevronDown,
  Sparkles,
  ListMusic,
  RefreshCw,
  ListPlus,
  Shuffle,
  Repeat,
  Repeat1,
} from 'lucide-react'
import { formatTime } from '../../lib/time'
import { playbackProgressStore, usePlaybackProgress } from '../../state/playbackStore'
import { Cover } from '../Cover'
import { ArtistLinks } from '../ArtistLinks.jsx'
import { TelemetryPill } from '../TelemetryPill'
import { LyricsPanel } from './LyricsPanel'

function SoloQueueBadge({ count }) {
  return <b className="queue-count-badge">{count > 99 ? '99+' : count}</b>
}

function ArtworkSeek({ total, onSeek }) {
  const [open, setOpen] = useState(false)
  const timer = useRef()
  useEffect(() => () => clearTimeout(timer.current), [])
  function reveal() {
    clearTimeout(timer.current)
    setOpen(true)
    timer.current = setTimeout(() => setOpen(false), 3200)
  }
  return <div className="fp-art-tools" data-open={open}>
    <button className="fp-show-seek" aria-label="Show skip controls" aria-expanded={open}
      onClick={() => open ? setOpen(false) : reveal()} />
    {[-10, 10].map(delta => {
      const Icon = delta < 0 ? RotateCcw : RotateCw
      return <button key={delta} className="fp-seek-step"
        aria-label={delta < 0 ? 'Back 10 seconds' : 'Forward 10 seconds'}
        onClick={() => {
          reveal()
          onSeek(Math.max(0, Math.min(total, playbackProgressStore.get() + delta)))
        }}><Icon size={27} aria-hidden="true"/><span>10</span></button>
    })}
  </div>
}

function FullPlayerTimeline({ total, canControl, onSeek, onLock }) {
  const live = usePlaybackProgress()
  const [draft,setDraft]=useState(null)
  const progress=draft ?? live
  const position = event => {
    const rect=event.currentTarget.getBoundingClientRect()
    return Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width))*total
  }
  const pct = total ? Math.min(100, Math.max(0, (progress / total) * 100)) : 0
  return (
    <>
      <div
        className={`timeline-track ${canControl ? '' : 'disabled'}`}
        onPointerDown={event=>{
          if (!event.isPrimary || event.button!==0) return
          if (!canControl) return onLock()
          event.currentTarget.setPointerCapture(event.pointerId)
          setDraft(position(event))
        }}
        onPointerMove={event=>{
          if(event.currentTarget.hasPointerCapture(event.pointerId)) setDraft(position(event))
        }}
        onPointerUp={event=>{
          if(!event.currentTarget.hasPointerCapture(event.pointerId)) return
          setDraft(null)
          if(canControl) onSeek(position(event))
        }}
        onLostPointerCapture={()=>setDraft(null)}
        aria-disabled={!canControl}
        aria-valuetext={formatTime(progress)}
        role="slider"
        aria-label="Playback position"
        aria-valuemin={0}
        aria-valuemax={Math.round(total)}
        aria-valuenow={Math.round(progress)}
        tabIndex={0}
        onKeyDown={(event) => {
          const targets = {
            Home: 0, End: total,
            ArrowRight: progress + 5, ArrowUp: progress + 5,
            ArrowLeft: progress - 5, ArrowDown: progress - 5,
          }
          if (!Object.hasOwn(targets, event.key)) return
          event.preventDefault()
          event.stopPropagation()
          if (!canControl) return onLock()
          if (total > 0) onSeek(Math.max(0, Math.min(total, targets[event.key])))
        }}
      >
        <div className="timeline-fill" style={{ width: `${pct}%` }} />
      </div>
      <div className="time-row">
        <b>{formatTime(progress)}</b>
        <span>{canControl ? '' : 'SYNCED TO ROOM'}</span>
        <span>{formatTime(total)}</span>
      </div>
    </>
  )
}

export function FullScreenPlayer({
  room,
  track,
  queue,
  isPlaying,
  playbackStopped,
  buffering,
  duration,
  volume,
  muted,
  liked,
  lyrics,
  canControl,
  onClose,
  onTogglePlay,
  onPrev,
  onNext,
  onSeek,
  onLock,
  onLike,
  onAddToPlaylist,
  onOpenArtist,
  onVolume,
  onToggleMute,
  onRetryLyrics,
  onToggleQueue,
  onPlayIndex,
  onCycleRepeat,
  onToggleShuffle,
  repeatMode = 'off',
  shuffleEnabled = false,
  recentIds, currentIndex, onMove, onRemove, onShare, onPlay, onQueue, onOpenAlbum,
  queueCount = 0,
  inRoom,
  translateOn,
  translating,
  onToggleTranslate,
}) {
  const total = duration || track?.duration || 0
  const [mobileTab, setMobileTab] = useState('player')
  const [wide, setWide] = useState(() => matchMedia('(min-width:961px)').matches)
  useEffect(() => {
    const media = matchMedia('(min-width:961px)')
    const sync = () => setWide(media.matches)
    media.addEventListener('change', sync)
    return () => media.removeEventListener('change', sync)
  }, [])
  const playerRef = useRef(null)
  useEffect(() => {
    const node = playerRef.current
    const previous = document.activeElement
    node.querySelector('.fp-head button')?.focus({preventScroll:true})
    return () => {
      if (!node.isConnected && previous?.isConnected) previous.focus({preventScroll:true})
    }
  }, [])
  function containFocus(event) {
    if (event.key !== 'Tab' || !event.currentTarget.contains(event.target)) return
    const controls = [...event.currentTarget.querySelectorAll('button,input,a[href],[tabindex]')]
      .filter(el => el.tabIndex >= 0 && !el.matches(':disabled') && el.getClientRects().length)
    const first = controls[0], last = controls.at(-1)
    if (event.target === (event.shiftKey ? first : last)) {
      event.preventDefault()
      ;(event.shiftKey ? last : first).focus()
    }
  }
  function navigateQueue() {
    setMobileTab("queue")
    playerRef.current.querySelector("#fp-tab-queue")?.focus({preventScroll:true})
  }
  function navigateTabs(event) {
    const items = [...event.currentTarget.querySelectorAll('[role=tab]')]
    const index = items.indexOf(event.target)
    const next = {Home:0, End:items.length-1, ArrowRight:(index+1)%items.length,
      ArrowLeft:(index+items.length-1)%items.length}[event.key]
    if (!Number.isInteger(next)) return
    event.preventDefault()
    event.stopPropagation()
    items[next].focus()
    items[next].click()
  }
  const panel = wide && mobileTab === 'player' ? 'queue' : mobileTab
  const tabs = {queue:'Up Next',lyrics:'Lyrics',related:'Related'}
  const closing = useRef(false)
  function minimize() {
    const node = playerRef.current
    if (closing.current) return
    if (!node || matchMedia('(prefers-reduced-motion: reduce)').matches) return onClose()
    closing.current = true
    const animation = node.animate([
      {opacity:1, scale:'1', translate:getComputedStyle(node).translate},
      {opacity:0, scale:'.9', translate:'0 22vh'}
    ], {duration:180, easing:'ease-in', fill:'forwards'})
    animation.finished.then(() => { if (node.isConnected) onClose() }, () => { closing.current = false })
  }
  const bodyRef = useRef(null)
  const tabSwipe = usePlayerSwipe({
    sheet: bodyRef,
    up: !wide && panel === 'player' ? navigateQueue : undefined,
    down: !wide && panel !== 'player' ? () => setMobileTab('player') : undefined,
  })
  const swipe=usePlayerSwipe({onNext:canControl?onNext:undefined,onPrev:canControl?onPrev:undefined,up:()=>setMobileTab('queue'),down:minimize})
  const collapse=usePlayerSwipe({down:minimize,sheet:playerRef})
  const [filter,setFilter] = useState('All')
  const [queueQuery,setQueueQuery]=useState('')
  const queueNeedle=queueQuery.trim().toLowerCase()
  const upcoming = queue.map((item,index)=>({item,index})).filter(({item,index})=>{
    if (!item || index <= currentIndex) return false
    if (queueNeedle && ![item.title,item.artist].some(value=>String(value||'').toLowerCase().includes(queueNeedle)))return false
    const familiar = liked.includes(item.id) || recentIds.includes(item.id)
    return filter === 'All' || familiar === (filter === 'Familiar')
  })
  const sortable = !inRoom && filter === 'All' && !queueNeedle
  const drag = useQueueDrag(onMove, sortable)
  const videoId = recommendationVideoId(track)
  const [relatedFilter,setRelatedFilter] = useState('All')
  const [related,setRelated] = useState(null)
  useEffect(() => {
    if (mobileTab !== 'related') return
    let active = true
    setRelatedFilter('All')
    setRelated(null)
    Promise.all([fetchYtRadio(videoId).catch(()=>[]),fetchYtArtist({name:track?.artist}).catch(()=>null)]).then(([songs,artist])=>{
      if(active)setRelated({songs:songs.filter(item=>recommendationVideoId(item)!==videoId),artists:artist?.relatedArtists || []})
    }).catch(()=>{if(active)setRelated({songs:[],artists:[]})})
    return ()=>{active=false}
  },[mobileTab,videoId,track?.artist])
  const suggestions = related?.songs.filter(item => {
    const familiar = liked.includes(item.id) || recentIds.includes(item.id)
    return relatedFilter === 'All' || familiar === (relatedFilter === 'Familiar')
  })
  return (
    <div className="full-player" ref={playerRef} role="dialog" aria-modal="true" aria-label="Now playing" onKeyDown={containFocus}>
      {track?.cover && <div key={track.id} className="fp-bg" style={{ backgroundImage: `url(${track.cover})` }} />}
      <div className="fp-scrim" />
      <div className="fp-inner">
        <header {...collapse} className="fp-head">
          <button className="icon-btn" onClick={minimize} aria-label="Close full player"><ChevronDown /></button>
          <div className="fp-head-copy">
            <span>{inRoom ? 'Room' : 'Now playing'}</span>
            <strong>{inRoom ? `${room.name} · ${room.members.length} listeners` : `${queue.length} in queue`}</strong>
          </div>
          <div className="head-spacer" />
        </header>

        <div {...tabSwipe} className="fp-mobile-tabs" role="tablist" onKeyDown={navigateTabs} aria-label="Player panels">
          {Object.entries(wide ? tabs : {player:'Player',...tabs}).map(([key,label])=>(
            <button key={key} role="tab" tabIndex={panel===key?0:-1} id={"fp-tab-"+key} aria-selected={panel===key} className={panel===key?'active':''} onClick={()=>setMobileTab(key)}>{label}</button>
          ))}
        </div>

        <div ref={bodyRef} className="fp-body" data-mobile-tab={panel}>
          <div className="fp-left" role={wide?undefined:"tabpanel"} aria-labelledby={wide?undefined:"fp-tab-player"}>
            <div className="fp-art-slot">
              <div {...swipe} className="fp-art-wrap" data-playing={isPlaying} key={track?.id}>
                <Cover track={track} size="" playing={isPlaying} />
                {canControl && total > 0 && <ArtworkSeek total={total} onSeek={onSeek} />}
              </div>
            </div>
            <div className="fp-info">
              {playbackStopped && <div className="fp-kicker" role="status">Playback paused · Retry</div>}
              <h2 className="fp-title">{track?.title}</h2>
              <p className="fp-artist"><ArtistLinks track={track} onOpenArtist={onOpenArtist} /> {track?.album?.name && <button className="text-btn" onClick={()=>onOpenAlbum(track.album)}>{track.album.name}</button>}</p>

              <div className="fp-timeline">
                <FullPlayerTimeline key={track?.id}
                  total={total}
                  canControl={canControl}
                  onSeek={onSeek}
                  onLock={onLock}
                />
              </div>

              <div className="fp-controls">
                <button
                  className={`icon-btn ${shuffleEnabled ? 'active' : ''}`}
                  onClick={onToggleShuffle}
                  aria-label={`Shuffle: ${shuffleEnabled ? 'On' : 'Off'}`}
                  aria-pressed={shuffleEnabled}
                  disabled={inRoom}
                >
                  <Shuffle />
                </button>
                <button className="icon-btn" onClick={onPrev} aria-label="Previous"><SkipBack /></button>
                <button className="fp-play" onClick={onTogglePlay} aria-label={playbackStopped ? 'Retry playback' : buffering ? 'Buffering' : isPlaying ? 'Pause' : 'Play'}>
                  {buffering ? <RefreshCw className="spin" /> : isPlaying ? <Pause /> : <Play />}
                </button>
                <button className="icon-btn" onClick={onNext} aria-label="Next"><SkipForward /></button>
                <button
                  className={`icon-btn ${repeatMode !== 'off' ? 'active' : ''}`}
                  onClick={onCycleRepeat}
                  aria-label={repeatMode === 'one' ? 'Repeat: Current Track' : repeatMode === 'all' ? 'Repeat: Queue' : 'Repeat: Off'}
                  disabled={inRoom}
                >
                  {repeatMode === 'one' ? <Repeat1 /> : <Repeat />}
                </button>

              </div>

              <div className="fp-bottom-row">
                <button
                  className="icon-btn fp-queue-btn"
                  onClick={()=>wide ? onToggleQueue() : navigateQueue()}
                  aria-label={`Up Next queue, ${queueCount} tracks`}
                  title={inRoom ? 'Room queue' : 'Playback queue'}

                >
                  <ListMusic />
                  {queueCount > 0 && <SoloQueueBadge count={queueCount} />}
                </button>
                <button className={`like-btn ${liked.includes(track?.id) ? 'liked' : ''}`} onClick={() => onLike(track)} aria-label="Like track" aria-pressed={liked.includes(track?.id)}><Heart /></button>
                <button className="icon-btn" onClick={() => onAddToPlaylist(track)} aria-label="Add to playlist" title="Add to playlist"><ListPlus /></button>
                {track?.videoId && <button className="text-btn" onClick={()=>onShare(track)}>Share</button>}
                <div className="volume-box">
                  <button className="icon-btn" onClick={onToggleMute} aria-label="Mute">
                    {muted || volume === 0 ? <VolumeX /> : volume < 0.5 ? <Volume1 /> : <Volume2 />}
                  </button>
                  <input
                    className="volume-slider"
                    type="range"
                    min="0"
                    max="1"
                    step="0.01"
                    value={muted ? 0 : volume}
                    onChange={(event) => onVolume(Number(event.target.value))}
                    aria-label="Volume"
                  />
                </div>
                {inRoom && track?.id !== 'empty' ? <TelemetryPill detail className="fp-sync-pill" /> : null}
              </div>
            </div>
          </div>

          {mobileTab==='lyrics' && <div className="fp-right" role="tabpanel" aria-label="Lyrics">
            <div className="social-head">
              <div className="social-head-copy">
                <h3>Lyrics</h3>
                <p>
                  <Sparkles size={10} />
                  {' '}
                  {lyrics?.status === 'ready' && lyrics.type === 'synced'
                    ? (inRoom ? 'Synced to the room' : 'Synced to playback')
                    : lyrics?.status === 'ready' && lyrics.type === 'plain'
                      ? 'Full lyrics'
                      : 'Synced lyrics'}
                </p>
              </div>
            </div>
            <LyricsPanel
              track={track}
              lyrics={lyrics}
              canControl={canControl}
              onSeek={onSeek}
              onLock={onLock}
              onRetry={onRetryLyrics}
              showTrack={false}
              translateOn={translateOn}
              translating={translating}
              onToggleTranslate={onToggleTranslate}
            />
          </div>}
          {panel==='queue' && <div {...drag} className="fp-queue" role="tabpanel" aria-label="Up Next">
            <h3>Playing from {inRoom?room.name:'your queue'}</h3>
            {(queue.length>3 || queueQuery) && <input type="search" className="queue-find" aria-label="Find in queue" placeholder="Find in queue" value={queueQuery} onChange={e=>setQueueQuery(e.target.value)}/>}
            <div className="fp-filters" role="group" aria-label="Queue filters">
            {['All','Familiar','Discover'].map(value=><button className="text-btn" key={value} aria-pressed={filter===value} onClick={()=>setFilter(value)}>{value}</button>)}
            </div>
            {[{item:queue[currentIndex],index:currentIndex},...upcoming].map(({item,index},position)=>{
              if (!item) return null
              const current=index===currentIndex
              return <UniversalTrackRow key={index+'-'+item.id} data-queue-index={sortable && !current ? index : undefined} className="fp-queue-row" aria-current={current?'true':undefined} track={item} onOpenArtist={onOpenArtist} onPlay={()=>onPlayIndex(index)} actions={current?<span>{isPlaying?'Now playing':'Paused'}</span>:inRoom ? <RoomVote room={room} trackId={item.id} title={item.title}/> : <>{index>currentIndex+1 && <button aria-label="Play next" title="Play next" onClick={()=>{onMove(index,currentIndex+1-index);setQueueQuery('');setFilter('All')}}><ListStart size={16}/></button>}<button aria-label="Move up" disabled={position===1} onClick={()=>onMove(index,upcoming[position-2].index-index,true)}><ArrowUp size={15}/></button><button aria-label="Move down" disabled={position===upcoming.length} onClick={()=>onMove(index,upcoming[position].index-index,true)}><ArrowDown size={15}/></button><button aria-label="Remove" onClick={()=>onRemove(index)}><RemoveIcon size={15}/></button></>}/>
            })}
            {!upcoming.length && <p>{filter==='All'&&!queueNeedle?'Nothing up next.':'No upcoming tracks match this filter.'}</p>}
          </div>}
          {mobileTab==='related' && <section className="fp-related" role="tabpanel"><h3>Similar songs</h3>{!related ? <p role="status">Loading recommendations…</p> : !related.songs.length && <p>No similar songs available.</p>}
            {!!related?.songs.length && <div className="fp-filters" role="group" aria-label="Similar song filters">
              {['All','Familiar','Discover'].map(value=><button className="text-btn" key={value} aria-pressed={relatedFilter===value} onClick={()=>setRelatedFilter(value)}>{value}</button>)}
            </div>}
            {!!related?.songs.length && !suggestions.length && <p role="status">No matching songs. Try All.</p>}
            {suggestions?.map(item=><UniversalTrackRow key={item.id} track={item} tracks={suggestions} onPlay={onPlay} onLike={onLike} liked={liked.includes(item.id)} onQueue={onQueue} onOpenArtist={onOpenArtist}/>)}
            {related?.artists.length>0 && <h3>Related artists</h3>}{related?.artists.map(artist=><button key={artist.browseId || artist.name} onClick={()=>onOpenArtist(artist)}>{artist.avatar && <img src={artist.avatar} alt=""/>}{artist.name}</button>)}
          </section>}
        </div>
      </div>
    </div>
  )
}
