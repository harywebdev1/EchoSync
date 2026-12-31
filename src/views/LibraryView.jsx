import { MixBoard, MixShortcut } from '../components/shared/MixBoard'
import { Link2, Ellipsis } from 'lucide-react'
import { UniversalTrackRow } from '../components/ui/UniversalTrackRow.jsx'
import { useSocial } from '../components/social/SocialContext.jsx'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import {
  Radio,
  Search,

  Plus,
  Heart,
  Play,
  X,
  ListMusic,
  Music2,
  Pencil,
  Trash2,
  Clock3,
  ListPlus,
  Shuffle,
} from 'lucide-react'
import { formatTime } from '../lib/time'
import { Cover } from '../components/Cover'
import { ArtistLinks } from '../components/ArtistLinks.jsx'

export function LibraryView({
  searchTracks,
  library,
  liked,
  recentIds,
  playlists,
  currentUser,
  activePlaylistId,
  onSelectPlaylist,
  onPlay,
  onOpenArtist,
  onLike,
  onAddToPlaylist,
  onAddToActivePlaylist,
  onSearch,
  onCreatePlaylist,
  onPlayPlaylist,
  onRenamePlaylist,
  onDeletePlaylist,
  onRemoveFromPlaylist,
  onShufflePlaylist, onSharePlaylist,
  onOpenPlaylist,
  onImportPlaylist,
}) {
  const social=useSocial()
  const tabsRef = useRef(null)
  function browse(next) {
    setTab(next)
    tabsRef.current?.scrollIntoView({block:'start'})
  }
  const detailRef = useRef(null)
  useLayoutEffect(() => { if (activePlaylistId) detailRef.current?.closest('.stage-scroll')?.scrollTo({ top: 0, behavior: 'instant' }) }, [activePlaylistId])
  const [tab, setTab] = useState('playlists')
  const [playlistQuery, setPlaylistQuery] = useState('')
  const [playlistResults, setPlaylistResults] = useState([])
  const [playlistSearchStatus, setPlaylistSearchStatus] = useState('idle')
  const [filterText,setFilterText]=useState('')
  const [sortBy,setSortBy]=useState('original')
  useLayoutEffect(()=>{setFilterText('');setSortBy('original')},[activePlaylistId,tab,currentUser?.id])
  const likedTracks = liked.map((id) => library[id]).filter(Boolean)
  const recent = recentIds.map((id) => library[id]).filter(Boolean)
  const activePlaylist = playlists.find((playlist) => playlist.id === activePlaylistId) || null
  const playlistTracks = activePlaylist ? activePlaylist.trackIds.map((id) => library[id]).filter(Boolean) : []

  const collection=activePlaylist?playlistTracks:tab==='liked'?likedTracks:tab==='recent'?recent:[]
  const needle=filterText.trim().toLowerCase()
  const visible=collection.filter(t=>[t.title,t.artist,t.album?.name].some(v=>String(v||'').toLowerCase().includes(needle)))
  if(sortBy==='reverse')visible.reverse()
  else if(sortBy!=='original')visible.sort((a,b)=>String(a[sortBy]||'').localeCompare(String(b[sortBy]||''),undefined,{numeric:true,sensitivity:'base'}))
  const showingSubset=needle || sortBy!=='original'
  const tools=collection.length>0 && <>
    <div className="collection-tools">
      <input type="search" aria-label="Filter saved tracks" placeholder="Filter by song or artist" value={filterText} onChange={e=>setFilterText(e.target.value)}/>
      <select value={sortBy} aria-label="Sort saved tracks" onChange={e=>setSortBy(e.target.value)}>
        <option value="original">Original order</option>
        <option value="reverse">Reverse order</option>
        <option value="title">Song title</option>
        <option value="artist">Artist</option>
      </select>
      {!activePlaylist && <button className="icon-btn" aria-label="Play filtered songs" disabled={!visible.length} onClick={()=>onPlay(visible[0],visible)}><Play/></button>}
    </div>
    {!visible.length && <p role="status">No matching tracks.</p>}
  </>
  useEffect(() => {
    if (activePlaylistId) setTab('playlists')
  }, [activePlaylistId])

  useEffect(() => {
    setPlaylistQuery('')
    setPlaylistResults([])
    setPlaylistSearchStatus('idle')
  }, [activePlaylistId])

  useEffect(() => {
    const trimmed = playlistQuery.trim()
    if (!activePlaylist || trimmed.length < 2) {
      setPlaylistResults([])
      setPlaylistSearchStatus('idle')
      return undefined
    }
    let cancelled = false
    setPlaylistSearchStatus('loading')
    const timer = setTimeout(() => {
      searchTracks(trimmed)
        .then((tracks) => {
          if (cancelled) return
          const existing = new Set(activePlaylist.trackIds)
          setPlaylistResults(tracks.filter((track) => !existing.has(track.id)).slice(0, 8))
          setPlaylistSearchStatus('ready')
        })
        .catch(() => {
          if (!cancelled) setPlaylistSearchStatus('error')
        })
    }, 340)
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [searchTracks, playlistQuery, activePlaylist])

  return (
    <div className="library-view">
      <header className="mix-heading"><h1>Your library</h1></header>
      {!activePlaylist && <MixBoard label="Your library">
        <MixShortcut tone="super" title="Playlists" count={playlists.length} unit="playlists" icon={ListMusic} action="Browse lists" onClick={()=>browse('playlists')}/>
        <MixShortcut tone="spotlight" title="Liked songs" icon={Heart} action={likedTracks.length+' liked'} onClick={()=>browse('liked')}/>
        <MixShortcut tone="station" title="History" count={recent.length} unit="tracks" icon={Clock3} action="Recent plays" onClick={()=>browse('recent')}/>
        <MixShortcut tone="together" title="Create" icon={Plus} action="New playlist" onClick={onCreatePlaylist}/>
      </MixBoard>}
      {!activePlaylist && tab==='liked' && likedTracks.length>0 && <div className="library-head-actions"><button
                  className="text-btn"
                  onClick={() => onImportPlaylist?.({ id: 'liked', name: 'Liked songs', trackIds: likedTracks.map((track) => track.id) })}
                >
                  <Radio size={12} /> Add Liked to Room
                </button></div>}

      {activePlaylist ? (
        <section ref={detailRef} className="playlist-detail">
          <div className="playlist-detail-head">
            <div className="playlist-mosaic large">
              {playlistTracks.slice(0, 4).map((cover) => (
                <span key={cover.id} style={cover.cover ? { backgroundImage: `url(${cover.cover})` } : { background: `linear-gradient(135deg, ${cover.c1}, ${cover.c2})` }} />
              ))}
              {!playlistTracks.length && <span className="mosaic-empty"><ListMusic /></span>}
            </div>
            <div className="playlist-detail-copy">
              <span className="eyebrow"><span className="seg" /> PLAYLIST</span>
              <h2>{activePlaylist.name}</h2>
              <p>{activePlaylist.description || `Made by ${currentUser?.name || 'you'} · ${playlistTracks.length} track${playlistTracks.length === 1 ? '' : 's'}`}</p>
              <div className="playlist-detail-actions"><button className="primary-btn" disabled={!visible.length} onClick={() => showingSubset?onPlay(visible[0],visible):onPlayPlaylist(activePlaylist)}><Play /> Play</button><button className="text-btn" onClick={()=>onSharePlaylist?.(activePlaylist)}><Link2 size={16}/> Share</button><details className="playlist-more"><summary className="text-btn"><Ellipsis size={16}/> More</summary><div className="playlist-more-menu"><button className="text-btn" aria-label="Playlist visibility" onClick={()=>social.toggleVisibility(activePlaylist.id)}>{activePlaylist.visibility==='private'?'Private':'Public'}</button>

                <button className="text-btn" disabled={!visible.length} onClick={() => onShufflePlaylist({...activePlaylist,trackIds:visible.map(t=>t.id)})}><Shuffle size={12} /> Shuffle</button>
                <button className="text-btn" disabled={!playlistTracks.length} onClick={() => onImportPlaylist?.(activePlaylist)}><Radio size={12} /> Add to Room</button>
                <button className="text-btn" onClick={() => onRenamePlaylist(activePlaylist)}><Pencil size={12} /> Edit</button>
                <button className="text-btn danger-btn" onClick={() => onDeletePlaylist(activePlaylist)}><Trash2 size={12} /> Delete</button>
                <button className="text-btn ghosted" onClick={() => onSelectPlaylist(null)}><X size={12} /> Close</button></div></details>
              </div>
            </div>
          </div>

          <div className="playlist-quick-add">
            <form className="playlist-search" onSubmit={(event) => event.preventDefault()}>
              <Search size={14} />
              <input
                value={playlistQuery}
                onChange={(event) => setPlaylistQuery(event.target.value)}
                placeholder="Find a song to add to this playlist..."
                aria-label="Search songs to add to playlist"
              />
              {playlistSearchStatus === 'loading' && <span className="spinner" />}
              <button type="button" className="text-btn playlist-global-search" onClick={onSearch}>
                <Search size={12} /> Global search
              </button>
            </form>
            {playlistSearchStatus === 'ready' && playlistResults.length > 0 && (
              <div className="playlist-search-results">
                {playlistResults.map((track) => (
                  <div key={track.id} className="playlist-search-row">
                    <Cover track={track} size="cover-size-sm" />
                    <div className="queue-copy">
                      <strong>{track.title}</strong>
                      <span><ArtistLinks track={track} onOpenArtist={onOpenArtist} /></span>
                    </div>
                    <span className="dur">{formatTime(track.duration)}</span>
                    <button
                      className="search-save"
                      onClick={() => onAddToActivePlaylist(track)}
                      aria-label="Add to this playlist"
                      title="Add to this playlist"
                    >
                      <Plus />
                    </button>
                  </div>
                ))}
              </div>
            )}
            {playlistSearchStatus === 'ready' && playlistResults.length === 0 && (
              <p className="playlist-search-note">No new songs matched that search. Try another title or artist.</p>
            )}
            {playlistSearchStatus === 'error' && (
              <p className="playlist-search-note">Search is unavailable right now. Try again in a moment.</p>
            )}
          </div>

          {tools}
          <div className="library-list">
            {playlistTracks.length === 0 ? (
              <div className="library-empty">
                <span className="empty-icon"><ListMusic /></span>
                <h4>This playlist is waiting</h4>
                <p>Add a song with +.</p>
                <button className="text-btn" onClick={onSearch}><Search size={12} /> Find songs</button>
              </div>
            ) : visible.map(track=><UniversalTrackRow key={track.id} className="library-row" track={track} tracks={visible} onPlay={onPlay} onLike={onLike} liked={liked.includes(track.id)} onOpenArtist={onOpenArtist} actions={<><button className="queue-heart queue-add" onClick={()=>onAddToPlaylist(track)} aria-label="Add to playlist"><ListPlus/></button><button className="queue-heart" onClick={()=>onRemoveFromPlaylist(activePlaylist.id,track.id)} aria-label="Remove from playlist"><X/></button></>}/>)}
          </div>
        </section>
      ) : (
        <>
          <div ref={tabsRef} className="library-tabs">
            <button className={tab === 'playlists' ? 'active' : ''} onClick={() => setTab('playlists')}><ListMusic /> Playlists</button>
            <button className={tab === 'liked' ? 'active' : ''} onClick={() => setTab('liked')}><Heart /> Liked songs</button>
            <button className={tab === 'recent' ? 'active' : ''} onClick={() => setTab('recent')}><Clock3 /> Recently played</button>
            <span className="grow" />

          </div>

          {tools}
          {tab === 'playlists' && (
            playlists.length === 0 ? (
              <div className="library-empty">
                <span className="empty-icon"><ListMusic /></span>
                <h4>No playlists yet</h4>
                <p>Create a playlist to get started.</p>
                <button className="primary-btn" onClick={onCreatePlaylist}><Plus /> Create playlist</button>
              </div>
            ) : (
              <div className="playlist-grid library-grid">
                {playlists.map((playlist) => {
                  const covers = playlist.trackIds.map((id) => library[id]).filter(Boolean).slice(0, 4)
                  return (
                    <article key={playlist.id} className="playlist-card"><button className="playlist-open" onClick={() => onOpenPlaylist(playlist)}>
                      <div className="playlist-mosaic">
                        {covers.length ? covers.map((cover) => (
                          <span key={cover.id} style={cover.cover ? { backgroundImage: `url(${cover.cover})` } : { background: `linear-gradient(135deg, ${cover.c1}, ${cover.c2})` }} />
                        )) : <span className="mosaic-empty"><Music2 /></span>}
                      </div>
                      <strong>{playlist.name}</strong>
                      <span>{playlist.trackIds.length} track{playlist.trackIds.length === 1 ? '' : 's'}</span>
                      </button>
                      <div className="playlist-controls">
                      <button type="button" className="playlist-room-btn"
                        title="Add playlist to Room"
                        aria-label={`Add ${playlist.name} to Room`}
                        onClick={(event) => {
                          event.stopPropagation()
                          onImportPlaylist?.(playlist)
                        }}
                      >
                        <Radio size={16} />
                      </button>
                      <button type="button" className="playlist-visibility" aria-label={`Visibility of ${playlist.name}`} onClick={event=>{event.stopPropagation();social.toggleVisibility(playlist.id)}}>{playlist.visibility==='private'?'Private':'Public'}</button>
                      {playlist.trackIds.length > 0 && <button className="playlist-play" aria-label={'Play '+playlist.name} onClick={()=>onPlayPlaylist(playlist)}><Play size={16}/></button>}
                      </div>
                    </article>
                  )
                })}
              </div>
            )
          )}

          {tab === 'liked' && (
            <div className="library-list">
              {likedTracks.length === 0 ? (
                <div className="library-empty">
                  <span className="empty-icon"><Music2 /></span>
                  <h4>Your liked songs live here</h4>
                  <p>Tap the heart on any song to save it.</p>
                  <button className="text-btn" onClick={onSearch}><Search size={12} /> Find something new</button>
                </div>
              ) : visible.map(track=><UniversalTrackRow key={track.id} className="library-row" track={track} tracks={visible} onPlay={onPlay} onLike={onLike} liked={true} onOpenArtist={onOpenArtist} actions={<button className="queue-heart queue-add" onClick={()=>onAddToPlaylist(track)} aria-label="Add to playlist"><ListPlus/></button>}/>)}
            </div>
          )}

          {tab === 'recent' && (
            <div className="library-list">
              {recent.length === 0 ? (
                <div className="library-empty">
                  <span className="empty-icon"><Clock3 /></span>
                  <h4>Nothing played yet</h4>
                  <p>Songs you play will show up here.</p>
                  <button className="text-btn" onClick={onSearch}><Search size={12} /> Play something</button>
                </div>
              ) : visible.map((track,index)=><UniversalTrackRow key={track.id+'-'+index} className="library-row" track={track} tracks={visible} onPlay={onPlay} onLike={onLike} liked={liked.includes(track.id)} onOpenArtist={onOpenArtist} actions={<button className="queue-heart queue-add" onClick={()=>onAddToPlaylist(track)} aria-label="Add to playlist"><ListPlus/></button>}/>)}
            </div>
          )}
        </>
      )}
    </div>
  )
}
