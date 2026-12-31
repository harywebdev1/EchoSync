import { useEffect, useLayoutEffect, useRef, useState, useMemo, Fragment } from 'react'
import {
  Clock3,
  Search,
  Heart,
  Play,
  Plus,
  Radio,
  X,
} from 'lucide-react'
import { fetchSearchCatalog, fetchSearchSuggestions, fetchYtArtist, fetchYtAlbum, fetchYtPlaylist } from '../lib/appServices.js'
import { UniversalTrackRow } from './ui/UniversalTrackRow.jsx'
import { UniversalButton } from './ui/UniversalButton.jsx'
import { Cover } from './Cover'
import { ArtistLinks } from './ArtistLinks.jsx'
import { getCanonicalSongStem } from '../core/trackIdentity.js'
import { rankBySearchSimilarity, searchSimilarity } from '../core/searchRanking.js'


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

  const [results, setResults] = useState([])
  const [status, setStatus] = useState('idle')
  const [filter,setFilter]=useState('All')
  const [retry,setRetry]=useState(0)
  const [submittedQuery,setSubmittedQuery]=useState('')
  const [editing,setEditing]=useState(true)
  const [activeSuggestion,setActiveSuggestion]=useState(-1)
  const [liveSuggestions,setLiveSuggestions]=useState([])
  const [entities,setEntities]=useState({artists:[],albums:[],playlists:[],topResult:null})
  const callbacks=useRef({onSearchCommit});callbacks.current={onSearchCommit}
  const recent=recentSearches.filter(value=>value && (!query.trim() || value.toLowerCase().includes(query.toLowerCase().trim()))).slice(0,6)
  const choices=useMemo(()=>{
    const seen=new Set()
    const list=[]
    function add(value,source) {
      if(!value?.trim() || seen.has(value.trim().toLowerCase()))return
      seen.add(value.trim().toLowerCase())
      list.push({value:value.trim(),recent:source==='recent',source})
    }
    recent.forEach(value=>add(value,'recent'))
    const needle=query.trim().toLowerCase()
    if(needle) {
      const saved=liked.map(id=>catalog[id]).filter(Boolean)
      for(const item of saved){
        if(list.length>=8)break
        if(item.title?.toLowerCase().includes(needle))add(item.title,'saved')
        if(item.artist?.toLowerCase().includes(needle))add(item.artist,'saved')
      }
      liveSuggestions.forEach(value=>add(value,'live'))
    } else suggestions.slice(0,5).forEach(item=>add(item.query,'taste'))
    return list.slice(0,12)
  },[query,recentSearches,liked,catalog,liveSuggestions,suggestions])
  const runQuery=value=>{
    const next=String(value || '').trim();if(!next)return
    setFilter('All');setQuery(next);setSubmittedQuery(next);setEditing(false);setActiveSuggestion(-1)
    if(next===submittedQuery)setRetry(value=>value+1)
  }
  useEffect(()=>{if(query.trim()!==submittedQuery)setEditing(true);setActiveSuggestion(-1)},[query])
  useEffect(()=>{
    const input=document.getElementById('canonical-search-input')
    const focused=event=>{if(event.target===input)setEditing(true)}
    const key=event=>{
      if(event.key==='Escape'){event.preventDefault();onClose();return}
      if(event.target!==input || event.isComposing)return
      if(event.key==='Enter'){event.preventDefault();event.stopPropagation();runQuery(editing && activeSuggestion>=0?(choices[activeSuggestion]?.value || query):query);return}
      if(!['ArrowDown','ArrowUp'].includes(event.key))return
      event.preventDefault();event.stopPropagation();setEditing(true)
      if(choices.length){const next=activeSuggestion<0?(event.key==='ArrowDown'?0:choices.length-1):(activeSuggestion+(event.key==='ArrowDown'?1:-1)+choices.length)%choices.length;setActiveSuggestion(next);document.getElementById('search-suggestion-'+next)?.scrollIntoView({block:'nearest'})}
    }
    document.addEventListener('keydown',key,true);document.addEventListener('focusin',focused);document.addEventListener('click',focused)
    if(input){input.setAttribute('aria-autocomplete','list');if(editing&&activeSuggestion>=0)input.setAttribute('aria-activedescendant','search-suggestion-'+activeSuggestion);else input.removeAttribute('aria-activedescendant')}
    return()=>{document.removeEventListener('keydown',key,true);document.removeEventListener('focusin',focused);document.removeEventListener('click',focused);input?.removeAttribute('aria-autocomplete');input?.removeAttribute('aria-activedescendant')}
  },[editing,activeSuggestion,query,choices.map(item=>item.value).join('|'),onClose])
  useEffect(()=>{
    let cancelled=false;const controller=new AbortController();setLiveSuggestions([])
    if(!editing || query.trim().length<1)return()=>controller.abort()
    const timer=setTimeout(()=>fetchSearchSuggestions(query.trim(),controller.signal).then(values=>{if(!cancelled)setLiveSuggestions(values)}).catch(()=>{}),150)
    return()=>{cancelled=true;clearTimeout(timer);controller.abort()}
  },[query,editing])
  useEffect(()=>{
    if(!submittedQuery || editing)return
    let cancelled=false;const controller=new AbortController()
    setStatus('loading');setResults([]);setEntities({artists:[],albums:[],playlists:[],topResult:null})
    ;(async()=>{
      const data=await fetchSearchCatalog(submittedQuery,{signal:controller.signal,filter:filter==='All'?undefined:filter.toLowerCase()})
      if (cancelled) return
      setEntities(data)
      setResults(data.songs)
      setStatus('ready')
      if (filter === 'All') callbacks.current.onSearchCommit?.(submittedQuery)
    })().catch(()=>{if(!cancelled)setStatus('error')})
    return()=>{cancelled=true;controller.abort()}
  },[submittedQuery,editing,filter,retry])
  const instant=useMemo(()=>{
        if(!submittedQuery)return[]
    const seen=new Set()
    return rankBySearchSimilarity(Object.values(catalog), submittedQuery).filter(t=>{
      if(!t?.id||t.preview||(t.duration>0&&t.duration<60))return false
      if(searchSimilarity(t,submittedQuery)<.48)return false
      const stem=getCanonicalSongStem(t)
      if(!stem||seen.has(stem))return false
      seen.add(stem);return true
    }).slice(0,50)
  },[catalog,submittedQuery])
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
    for (const track of filter==='Artists'?[]:visibleResults) {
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
  }, [visibleResults,entities.artists,filter])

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
    const previous = document.activeElement
    const input = document.getElementById('canonical-search-input')
    const dialog = document.getElementById('search-command-surface')
    const viewport = window.visualViewport
    const resize = () => {
      dialog.parentElement.style.height = (viewport?.height || innerHeight)+'px'
      dialog.parentElement.style.top = (viewport?.offsetTop || 0)+'px'
    }
    resize()
    input.focus({preventScroll:true})
    viewport?.addEventListener('resize',resize)
    viewport?.addEventListener('scroll',resize)
    return () => {
      viewport?.removeEventListener('resize',resize)
      viewport?.removeEventListener('scroll',resize)
      previous?.focus?.({preventScroll:true})
    }
  }, [])
  const counts = { Songs: visibleResults.length, Artists: artistCards.length, Albums: entities.albums.length, Playlists: entities.playlists.length }
  const empty = filter === 'All' ? !entities.topResult && !Object.values(counts).some(Boolean) : !counts[filter]
  const entityHero=filter==='All' && entities.topResult?.kind!=='song' ? entities.topResult : null
  const playEntity=async radio=>{
    try{
      const entry=entityHero
      const tracks=entry.kind==='artist'?(await fetchYtArtist(entry))?.songs:entry.kind==='album'?await fetchYtAlbum(entry):(await fetchYtPlaylist(entry.browseId)).tracks
      if(tracks?.length)(radio?onRadio:onPlay)?.(tracks[0],tracks);else setStatus('error')
    }catch{setStatus('error')}
  }

  return (
    <div className="search-command-root">
      <button tabIndex={-1} className="search-dismiss" aria-label="Dismiss search" onClick={onClose} />
      <section id="search-command-surface" className="search-modal search-command-surface" role="dialog" aria-modal="true" aria-label="Search results" onKeyDown={e=>{
        if (e.key!=='Tab') return
        const controls=[...e.currentTarget.querySelectorAll('button:not(:disabled),input')].filter(el=>el.offsetWidth && el.tabIndex>=0)
        if (e.target===controls.at(e.shiftKey?0:-1)) {
          e.preventDefault()
          controls.at(e.shiftKey?-1:0)?.focus()
        }
      }}>
        <div className="canonical-search" data-testid="canonical-search">
          <Search aria-hidden="true"/>
          <input id="canonical-search-input" type="search" aria-label="Search songs, artists, moods" placeholder="Search music" autoComplete="off" value={query} onChange={e=>setQuery(e.target.value)}/>
          {query && <button className="icon-btn" aria-label="Clear search" onClick={()=>{setQuery('');document.getElementById('canonical-search-input').focus()}}><X/></button>}
        </div>
        <div className="search-toolbar">
          {!editing ? (
            <div className="search-filter-tabs" role="tablist" aria-label="Search categories" onKeyDown={event=>{
              const tabs=Array.from(event.currentTarget.querySelectorAll('[role=tab]'))
              const i=tabs.indexOf(event.target)
              const next={ArrowLeft:(i+tabs.length-1)%tabs.length,ArrowRight:(i+1)%tabs.length,Home:0,End:tabs.length-1}[event.key]
              if(i<0 || !Number.isInteger(next))return
              event.preventDefault()
              event.stopPropagation()
              tabs[next].focus()
              tabs[next].click()
            }}>{['All','Songs','Artists','Albums','Playlists'].map(value=><UniversalButton key={value} role="tab" aria-selected={filter===value} variant={filter===value?'glass':'ghost'} size="sm" onClick={()=>setFilter(value)}>{value}</UniversalButton>)}</div>
          ) : query.trim() ? (
            <button className="search-submit" onClick={()=>runQuery(query)}><Search size={16}/><span>Search for “{query.trim()}”</span></button>
          ) : recent.length ? (
            <div className="search-caption"><span>Recent searches</span><button className="text-btn" onClick={onClearRecentSearches}>Clear all</button></div>
          ) : <p>Search songs, artists, albums and playlists.</p>}
          <button className="icon-btn search-compact-close" onClick={onClose} aria-label="Close search"><X /></button>
        </div>
        {context.mode === 'room' && <div className="search-room-context" data-testid="search-context"><Radio size={14} /> {context.roomName}{!canAddToRoom && ' · Admin/DJ only'}</div>}
        <div className={`search-results ${!editing?'searching':''}`}>
          {editing ? <div className="search-autocomplete" role="listbox" aria-label="Search suggestions">
            {choices.map((item,index)=>{const value=item.value;const prefix=value.toLowerCase().startsWith(query.toLowerCase())?query.length:0;return <div id={'search-suggestion-'+index} role="option" data-source={item.source} aria-selected={activeSuggestion===index} className={'search-suggestion-row '+(activeSuggestion===index?'active':'')} key={(item.recent?'recent:':'live:')+value}><button className="search-suggestion-select" onMouseEnter={()=>setActiveSuggestion(index)} onClick={()=>runQuery(value)}>{item.recent?<Clock3 size={16}/>:item.source==='saved'?<Heart size={16}/>:item.source==='taste'?<Radio size={16}/>:<Search size={16}/>}<span>{value.slice(0,prefix)}<strong>{value.slice(prefix)}</strong></span></button>{item.recent&&<button className="icon-btn" aria-label={'Remove '+value+' from recent searches'} onClick={()=>onRemoveRecentSearch?.(value)}><X size={14}/></button>}</div>})}
          </div> : <>
          {submittedQuery && <>
            {entityHero&&<><div className="search-caption"><span>Top result</span></div><section className="search-top-result search-entity-top"><button className="search-entity-open" onClick={()=>entityHero.kind==='artist'?openArtist(entityHero):entityHero.kind==='album'?onOpenAlbum?.(entityHero):onOpenPlaylist?.(entityHero.browseId)}><img src={entityHero.avatar || entityHero.cover} alt=""/><span><strong>{entityHero.name}</strong><small>{entityHero.kind} · {entityHero.subtitle || entityHero.artist}</small></span></button><div className="search-result-actions"><UniversalButton variant="glass" size="sm" onClick={()=>playEntity(false)}><Play size={14}/> Play</UniversalButton><UniversalButton variant="glass" size="sm" onClick={()=>playEntity(true)}><Radio size={14}/> Radio</UniversalButton></div></section></>}
            {(filter==='All'||filter==='Albums') && entities.albums.length>0 && <section className="search-entity-section" aria-label="Matching albums"><h3>Albums</h3><div className="search-artist-row">{entities.albums.map(album=><button className="search-artist-card" key={album.browseId} onClick={()=>onOpenAlbum?.(album)}><img src={album.thumbnail || album.cover} alt="" loading="lazy"/><strong>{album.name || album.title}</strong><small>{album.artist || 'Album'}</small></button>)}</div></section>}
            {(filter==='All'||filter==='Playlists') && entities.playlists.length>0 && <section className="search-entity-section" aria-label="Matching playlists"><h3>Playlists</h3><div className="search-artist-row">{entities.playlists.map(item=><button key={item.browseId} className="search-artist-card" onClick={()=>onOpenPlaylist?.(item.browseId)}><img src={item.cover} alt=""/><strong>{item.name}</strong></button>)}</div></section>}
            {filter!=='All' && filter!=='Songs' && status==='ready' && !(filter==='Artists'?artistCards.length:filter==='Albums'?entities.albums.length:entities.playlists.length) && <p>No {filter.toLowerCase()} returned for this search.</p>}
          </>}
          {status === 'loading' && (
            <div className="search-loading"><span className="spinner" /> Searching the catalogue...</div>
          )}

          {status === 'ready' && empty && (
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
              <div className="search-caption"><span>{filter==='All'&&!entityHero?'Top result':'Songs'}</span></div>
              {visibleResults.map((track, index) => (
                <Fragment key={track.id}>{index === 1 && filter==='All' && !entityHero && <h3 className="search-song-heading">Songs</h3>}{index>0 || filter==='Songs' || entityHero ? <UniversalTrackRow className="search-result" data-provider={track.provider} data-track-id={track.id} track={track} tracks={visibleResults} onPlay={onPlay} onLike={onLike} onQueue={onQueue} onOpenArtist={onOpenArtist} liked={liked.includes(track.id)} onPrefetch={onPrefetch}/> : <div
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
                  onKeyDown={event => {
                    if (event.target !== event.currentTarget || !['Enter', ' '].includes(event.key)) return
                    event.preventDefault()
                    event.stopPropagation()
                    if (!event.repeat) onPlay(track, visibleResults)
                  }}
                >
                  <Cover track={track} size="cover-size-sm" />
                  <div className="search-copy">
                    <strong>{track.title}</strong>
                    <small className="search-entity-type">Song</small><ArtistLinks track={track} onOpenArtist={onOpenArtist} className="search-artist-links" />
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
                      {pendingTrackId === track.id ? <span className="spinner" /> : <Play />} Play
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
          </>}
        </div>


      </section>
    </div>
  )
}
