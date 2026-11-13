import { useEffect, useLayoutEffect, useRef, useState, useMemo, Fragment } from 'react'
import {
  Clock3,
  Heart,
  Play,
  Plus,
  Radio,
  X,
} from 'lucide-react'
import { fetchSearchCatalog, fetchSearchSuggestions } from '../lib/appServices.js'
import { UniversalTrackRow } from './ui/UniversalTrackRow.jsx'
import { UniversalButton } from './ui/UniversalButton.jsx'
import { Cover } from './Cover'
import { ArtistLinks } from './ArtistLinks.jsx'
import { getCanonicalSongStem } from '../core/trackIdentity.js'
import { rankBySearchSimilarity, searchSimilarity } from '../core/searchRanking.js'

const SEARCH_CATEGORIES = [
  { id: 'coke-studio-indie', label: 'Coke Studio & Indie', query: 'Coke Studio indie songs', c1: '#633317', c2: '#e9a665' },
  { id: 'sufi-qawwali', label: 'Sufi & Qawwali', query: 'Sufi qawwali songs', c1: '#4a3516', c2: '#d4ad58' },
  { id: 'punjabi-hits', label: 'Punjabi Hits', query: 'Punjabi hits', c1: '#173c31', c2: '#54c897' },
  { id: 'bollywood-fresh', label: 'Bollywood Fresh', query: 'new Bollywood songs', c1: '#4a1f31', c2: '#e78c9f' },
  { id: 'late-night-lofi', label: 'Late Night Lo-Fi', query: 'late night lofi songs', c1: '#282547', c2: '#a395e4' },
  { id: 'global-charts', label: 'Global Charts', query: 'global chart hits', c1: '#19325b', c2: '#75a6ee' },
  { id: 'workout-energy', label: 'Workout Energy', query: 'workout energy songs', c1: '#541f20', c2: '#ec7f73' },
  { id: 'spiritual-naat', label: 'Spiritual & Naat', query: 'Naat spiritual songs', c1: '#1d4339', c2: '#86d1ab' },
]

export function SearchOverlay({
  onClose,
  onOpenArtist,
  onOpenAlbum,
  onOpenPlaylist,
  query, onQueryChange, liked = [], onLike,
  onPlay,
  onRadio,
  onQueue,
  onPrefetch,
  onAddToPlaylist,
  onSearch,
  catalog = {},
  suggestions = [],
  recentSearches = [],
  onSearchCommit,
  onRemoveRecentSearch,
  onClearRecentSearches,
  tasteTracks = [],
  context = { mode: 'solo', roomName: '' },
  canControlRoom = false,
  canAddToRoom = canControlRoom,
  pendingTrackId = '',
}) {
  const setQuery = onQueryChange
  const prefetchTimer = useRef(0)
  const cancelPrefetch = () => {
    if (prefetchTimer.current) clearTimeout(prefetchTimer.current)
    prefetchTimer.current = 0
  }
  const schedulePrefetch = (track) => {
    if (!onPrefetch || !track?.id) return
    cancelPrefetch()
    prefetchTimer.current = setTimeout(() => onPrefetch(track), 120)
  }
  useEffect(() => () => cancelPrefetch(), [])
  const [anchor, setAnchor] = useState({})
  const [results, setResults] = useState([])
  const [status, setStatus] = useState('idle')
  const [filter, setFilter] = useState('All')
  const [retry,setRetry]=useState(0)
  const [liveSuggestions, setLiveSuggestions] = useState([])
  const [entities, setEntities] = useState({artists:[],albums:[],playlists:[]})
  useEffect(()=>{
    if(filter==='All'||query.trim().length<2)return
    const controller=new AbortController();let cancelled=false
    const timer=setTimeout(()=>{
      setStatus('loading')
      fetchSearchCatalog(query.trim(),{signal:controller.signal,filter:filter.toLowerCase()}).then(data=>{if(!cancelled){setEntities(data);if(filter==='Songs')setResults(data.songs);setStatus('ready')}}).catch(()=>{if(!cancelled)setStatus('error')})
    },180)
    return()=>{cancelled=true;controller.abort();clearTimeout(timer)}
  },[filter,query,retry])
  useEffect(() => {
    const controller = new AbortController()
    setLiveSuggestions([])
    if (query.trim().length < 2) return () => controller.abort()
    const timer = setTimeout(() => fetchSearchSuggestions(query.trim(),controller.signal).then(setLiveSuggestions).catch(()=>{}),180)
    return () => { clearTimeout(timer); controller.abort() }
  }, [query])

  const callbacks=useRef({onSearch,onSearchCommit});callbacks.current={onSearch,onSearchCommit}
  useEffect(()=>{const key=e=>{if(e.key==='Escape')onClose()};window.addEventListener('keydown',key);return()=>window.removeEventListener('keydown',key)},[onClose])
  useEffect(()=>{
    const trimmed=query.trim();let cancelled=false,deadline
    if(trimmed.length<2){setStatus('idle');setResults([]);return}
    if(filter!=='All')return
    setStatus('loading');setResults([]);setEntities({artists:[],albums:[],playlists:[]})
    const controller=new AbortController()
    // Catalog and autocomplete have independent cancellation and deadlines.
    const timeout=new Promise((_,reject)=>{deadline=setTimeout(()=>{controller.abort();reject(new Error('Search timed out'))},12000)})
    const timer=setTimeout(async()=>{
      callbacks.current.onSearchCommit?.(trimmed)
      try{const found=await Promise.race([callbacks.current.onSearch(trimmed,{signal:controller.signal,retry:retry>0}).then(tracks=>{fetchSearchCatalog(trimmed,{signal:controller.signal}).then(catalog=>{if(!cancelled)setEntities(catalog)}).catch(()=>{});return tracks}),timeout]);if(!cancelled){setResults(found);setStatus('ready')}}
      catch{if(!cancelled)setStatus('error')}
      finally{clearTimeout(deadline)}
    },150)
    return()=>{cancelled=true;clearTimeout(timer);clearTimeout(deadline);controller.abort()}
  },[query,retry,filter])
  const instant=useMemo(()=>{
    const _words=query.toLowerCase().trim().split(/\s+/).filter(Boolean)
    if(query.trim().length<2)return[]
    const seen=new Set()
    return rankBySearchSimilarity(Object.values(catalog), query).filter(t=>{
      if(!t?.id||t.preview||(t.duration>0&&t.duration<60))return false
      if(searchSimilarity(t,query)<.48)return false
      const stem=getCanonicalSongStem(t)
      if(!stem||seen.has(stem))return false
      seen.add(stem);return true
    }).slice(0,50)
  },[catalog,query])
  const visibleResults=useMemo(()=>{
    const seen=new Set(),merged=[]
    for(const track of [...results,...instant]){
      if(!track?.id)continue
      const stem=getCanonicalSongStem(track)
      if(!stem||seen.has(stem))continue
      seen.add(stem);merged.push(track)
    }
    return merged
  },[results,instant])

  // Artist cards come from the same YouTube Music rows: every song carries its
  // artists with a browseId, so no extra search is needed to show them.
  const artistCards = useMemo(() => {
    const map = new Map()
    for (const artist of entities.artists) { if (artist?.browseId) map.set(artist.browseId,{...artist,avatar:artist.avatar || artist.thumbnail || artist.cover,count:100}) }
    for (const track of visibleResults) {
      const artists = Array.isArray(track.artists) && track.artists.length
        ? track.artists
        : [{ name: track.artist }]
      for (const artist of artists) {
        if (!artist?.name) continue
        const key = artist.browseId || artist.name.toLowerCase()
        const entry = map.get(key) || {
          name: artist.name,
          browseId: artist.browseId || '',
          avatar: '',
          count: 0,
        }
        entry.count += 1
        if (!entry.avatar) entry.avatar = track.cover || ''
        map.set(key, entry)
      }
    }
    return [...map.values()]
      .filter((artist) => artist.browseId)
      .sort((a, b) => b.count - a.count)
      .slice(0, 6)
  }, [visibleResults,entities.artists])

  const openArtist = (artist) => {
    if (!artist?.name && !artist?.browseId) return
    onOpenArtist?.(artist)
  }

  // Warm the first visible rows so a click starts from an already resolved
  // full-length source instead of a cold provider lookup.
  useEffect(() => {
    if (!onPrefetch || !visibleResults.length) return undefined
    const timers = visibleResults.slice(0, 3).map((track, index) => setTimeout(() => onPrefetch(track), 180 * index))
    return () => timers.forEach(clearTimeout)
  }, [onPrefetch, visibleResults])

  useLayoutEffect(() => {
    const place = () => {
      const rect = document.querySelector('.canonical-search')?.getBoundingClientRect()
      if (rect) setAnchor({ '--search-top': rect.bottom + 10 + 'px', '--search-center': rect.left + rect.width / 2 + 'px' })
    }
    place(); window.addEventListener('resize', place)
    return () => window.removeEventListener('resize', place)
  }, [])
  const runQuery = (value) => {
    const next = String(value || '').trim()
    if (!next) return
    setQuery(next)
  }

  const fallbackSuggestions = suggestions.length
    ? suggestions
    : [...new Set(tasteTracks.map((track) => track.artist).filter(Boolean))]
      .slice(0, 4)
      .map((artist) => ({ label: artist, query: `${artist} songs` }))
  const recent = recentSearches.filter(Boolean).slice(0, 6)
  const picks = useMemo(() => tasteTracks.filter((track, index, list) =>
    track?.id && list.findIndex((item) => getCanonicalSongStem(item) === getCanonicalSongStem(track)) === index,
  ).slice(0, 5), [tasteTracks])

  return (
    <div className="search-command-root" style={anchor}>
      <button className="search-dismiss" aria-label="Dismiss search" onClick={onClose} />
      <section id="search-command-surface" className="search-modal search-command-surface" aria-label="Search results">
        <button className="icon-btn search-compact-close" onClick={onClose} aria-label="Close search"><X /></button>
        {context.mode === 'room' && <div className="search-room-context" data-testid="search-context"><Radio size={14} /> {context.roomName}{!canAddToRoom && ' · Admin/DJ only'}</div>}
        <div className={`search-results ${query.trim().length>=2?'searching':''}`}>
          {query.trim().length >= 2 && <>
            <div className="search-filter-tabs" role="tablist" aria-label="Search categories">{['All','Songs','Artists','Albums','Playlists'].map(value=><UniversalButton key={value} role="tab" aria-selected={filter===value} variant={filter===value?'glass':'ghost'} size="sm" onClick={()=>setFilter(value)}>{value}</UniversalButton>)}</div>
            {liveSuggestions.length>0 && <div className="search-live-suggestions" aria-label="Search suggestions">{liveSuggestions.map(value=><button key={value} className="text-btn" onClick={()=>runQuery(value)}>{value}</button>)}</div>}
            {(filter==='All'||filter==='Albums') && entities.albums.length>0 && <section className="search-entity-section" aria-label="Matching albums"><h3>Albums</h3><div className="search-artist-row">{entities.albums.map(album=><button className="search-artist-card" key={album.browseId} onClick={()=>onOpenAlbum?.(album)}><img src={album.thumbnail || album.cover} alt="" loading="lazy"/><strong>{album.name || album.title}</strong><small>{album.artist || 'Album'}</small></button>)}</div></section>}
            {(filter==='All'||filter==='Playlists') && entities.playlists.length>0 && <section className="search-entity-section" aria-label="Matching playlists"><h3>Playlists</h3><div className="search-artist-row">{entities.playlists.map(item=><button key={item.browseId} className="search-artist-card" onClick={()=>onOpenPlaylist?.(item.browseId.replace(/^VL/,''))}><img src={item.cover} alt=""/><strong>{item.name}</strong></button>)}</div></section>}
            {filter!=='All' && filter!=='Songs' && status==='ready' && !(filter==='Artists'?artistCards.length:filter==='Albums'?entities.albums.length:entities.playlists.length) && <p>No {filter.toLowerCase()} returned for this search.</p>}
          </>}
          {status === 'idle' && (
            <div className="search-idle">
              {(
                <section className="search-block search-recent" data-testid="search-recent">
                  <div className="search-caption">
                    <span>Recent searches</span>
                    <button className="text-btn" onClick={onClearRecentSearches}>Clear all</button>
                  </div>

                  <div className="recent-search-list">
                    {recent.map((item) => (
                      <span key={item} className="recent-search-chip">
                        <button className="recent-search-go" onClick={() => runQuery(item)}>
                          <Clock3 size={11} /> {item}
                        </button>
                        <button
                          className="recent-search-remove"
                          onClick={() => onRemoveRecentSearch?.(item)}
                          aria-label={`Remove ${item} from recent searches`}
                        >
                          <X size={10} />
                        </button>
                      </span>
                    ))}
                  </div>
                </section>
              )}

              <section className="search-block" data-testid="search-suggestions">
                <div className="search-caption">
                  <span>Trending & picked for you</span>
                </div>
                {fallbackSuggestions.length ? (
                  <div className="suggestion-chips">
                    {fallbackSuggestions.map((suggestion) => (
                      <button key={suggestion.label} onClick={() => runQuery(suggestion.query)}>{suggestion.label}</button>
                    ))}
                    {SEARCH_CATEGORIES.slice(0, 4).map(category => <button key={category.id} onClick={() => runQuery(category.query)}>{category.label}</button>)}
                  </div>
                ) : (
                  <p className="search-idle-note">Search any song, artist or mood to start listening.</p>
                )}
              </section>

              {picks.length > 0 && (
                <section className="search-block">
                  <div className="search-caption"><span>Quick Picks for You</span></div>
                  <div className="search-quick-rows">{picks.map(track => <div className="search-quick-row" key={track.id} onMouseEnter={() => schedulePrefetch(track)} onMouseLeave={cancelPrefetch}><Cover track={track} /><div><strong>{track.title}</strong><span>{track.artist}</span></div><button className="icon-btn" aria-label={`Play ${track.title}`} onClick={() => onPlay(track, picks)}><Play /></button><button className="icon-btn" aria-label={`Queue ${track.title}`} onClick={() => onQueue(track)} disabled={context.mode === 'room' && !canAddToRoom}><Plus /></button></div>)}</div>
                </section>
              )}
            </div>
          )}

          {status === 'loading' && (
            <div className="search-loading"><span className="spinner" /> Searching the catalogue...</div>
          )}

          {status === 'ready' && visibleResults.length === 0 && (
            <div className="no-results">
              <span>No results for "{query}".</span>
            </div>
          )}

          {status === 'error' && (
            <div className="search-recovery" role="status">Search is slow. Instant matches are still playable. <button className="text-btn" onClick={()=>setRetry(n=>n+1)}>↻ Retry search</button></div>
          )}

          {instant.length>0 && status!=='ready' && <h3 className="instant-label">Instant matches</h3>}
          {status === 'ready' && (filter==='All'||filter==='Artists') && artistCards.length > 0 && (
            <section className="search-artist-section" aria-label="Matching artists">
              <div className="search-caption"><span>Artists</span></div>
              <div className="search-artist-row">
                {artistCards.map((artist) => (
                  <button
                    key={artist.browseId || artist.name}
                    type="button"
                    className="search-artist-card"
                    onClick={() => openArtist(artist)}
                    aria-label={`Open ${artist.name}'s profile`}
                  >
                    <span className="search-artist-avatar">
                      {artist.avatar ? <img src={artist.avatar} alt="" loading="lazy" /> : <Radio />}
                    </span>
                    <strong>{artist.name}</strong>
                    <small>Artist</small>
                  </button>
                ))}
              </div>
            </section>
          )}
          {(filter==='All'||filter==='Songs') && visibleResults.length > 0 && (
            <>
              <div className="search-caption"><span>{filter==='All'?'Top result':'Songs'}</span></div>
              {visibleResults.map((track, index) => (
                <Fragment key={track.id}>{index === 1 && <h3 className="search-song-heading">Songs</h3>}{index>0 || filter==='Songs' ? <UniversalTrackRow className="search-result" data-provider={track.provider} data-track-id={track.id} track={track} tracks={visibleResults} onPlay={onPlay} onLike={onLike} onQueue={onQueue} onOpenArtist={onOpenArtist} liked={liked.includes(track.id)} onPrefetch={onPrefetch}/> : <div
                  key={track.id}
                  className={`search-result ${index === 0 && filter==='All' ? 'search-top-result' : ''}`}
                  role="button"
                  tabIndex={0}
                  data-provider={track.provider}
                  data-track-id={track.id}
                  onMouseEnter={() => schedulePrefetch(track)}
                  onMouseLeave={cancelPrefetch}
                  onFocus={() => schedulePrefetch(track)}
                  onBlur={cancelPrefetch}
                  onClick={() => onPlay(track, visibleResults)}
                  onKeyDown={(event) => event.key === 'Enter' && onPlay(track, visibleResults)}
                >
                  <Cover track={track} size="cover-size-sm" />
                  <div className="search-copy">
                    <strong>{track.title}</strong>
                    <ArtistLinks track={track} onOpenArtist={onOpenArtist} className="search-artist-links" />
                    {pendingTrackId === track.id && <span className="search-pending-copy">Loading stream...</span>}
                  </div>
                  <div className="search-result-actions">
                    {index===0 && filter==='All' && <UniversalButton size="sm" variant="glass" onClick={event=>{event.stopPropagation();onRadio?.(track,visibleResults)}}><Radio size={14}/> Radio</UniversalButton>}
                    <button
                      className="search-play"
                      disabled={context.mode === 'room' && !canControlRoom}
                      onClick={(event) => {
                        event.stopPropagation()
                        onPlay(track, visibleResults)
                      }}
                      aria-label={context.mode === 'room' ? 'Play in Room' : 'Play in Solo Mode'}
                      title={context.mode === 'room' ? 'Play in Room' : 'Play in Solo Mode'}
                    >
                      {pendingTrackId === track.id ? <span className="spinner" /> : <Play />}
                    </button>
                    <button
                      className="search-save"
                      onClick={(event) => {
                        event.stopPropagation()
                        onLike(track)
                      }}
                      aria-label={`${liked.includes(track.id) ? 'Unlike' : 'Like'} ${track.title}`}
                      title="Like song"
                    >
                      <Heart fill={liked.includes(track.id) ? 'currentColor' : 'none'} />
                    </button>
                    <button
                      className="search-add"
                      onClick={(event) => {
                        event.stopPropagation()
                        onQueue(track)
                      }}
                      aria-label={context.mode === 'room' ? 'Add to Room Queue' : 'Add to Solo Queue'}
                      title={context.mode === 'room' ? 'Add to Room Queue' : 'Add to Solo Queue'}
                      disabled={context.mode === 'room' && !canAddToRoom}
                    >
                      <Plus />
                      <span>{context.mode === 'room' ? 'Room Queue' : 'Solo Queue'}</span>
                    </button>
                  </div>
                </div>}</Fragment>
              ))}
            </>
          )}
        </div>


      </section>
    </div>
  )
}
