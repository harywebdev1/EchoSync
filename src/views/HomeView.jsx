import { MixBoard, MixPanel, MixShortcut, Wave } from '../components/shared/MixBoard'
import { memo, useEffect, useMemo, useRef, useState } from 'react'
import { ArrowUpRight, Search, ChevronLeft, ChevronRight, Heart, Clock3, Music2, Play, Plus, Radio, Shuffle } from 'lucide-react'
import { isMusicRecommendation } from '../core/musicEligibility.js'
import { mergeMoodCatalog, allocateHomeShelves } from '../core/moodFeed.js'
import { useLiveMoodFeed } from '../hooks/useLiveMoodFeed.js'
import { useYtHomeFeed } from '../hooks/useYtHomeFeed.js'
import { UniversalTrackRow } from '../components/ui/UniversalTrackRow.jsx'
import { Cover } from '../components/Cover'
import { TrackCard } from '../components/TrackCard'
import { HOME_MOODS, rankListenerTracks, topTasteLabels } from '../core/listenerProfile.js'

function Collage({ tracks, className = '' }) {
  if (!tracks.length) return <div className={`home-collage empty-playlist-cover ${className}`}><Music2/></div>
  return <div className={`home-collage ${className}`} aria-label="Your listening artwork">{Array.from({ length: 4 }, (_, i) => <Cover key={i} track={tracks[i % Math.max(tracks.length, 1)]} size="" />)}</div>
}

function Shelf({ title, subtitle, tracks, liked, onPlay, onLike, onOpenArtist }) {
  const scroll = useRef(null)
  if (!tracks.length) return null
  return <section className="home-section home-shelf">
    <div className="home-section-head"><div><p>{subtitle}</p><h2>{title}</h2></div><div className="shelf-arrows"><button className="icon-btn" aria-label={`Scroll ${title} left`} onClick={() => scroll.current?.scrollBy({ left: -380, behavior: 'smooth' })}><ChevronLeft /></button><button className="icon-btn" aria-label={`Scroll ${title} right`} onClick={() => scroll.current?.scrollBy({ left: 380, behavior: 'smooth' })}><ChevronRight /></button></div></div>
    <div className="shelf-scroll" ref={scroll}>{tracks.map(track => <TrackCard key={track.id} track={track} liked={liked.includes(track.id)} onPlay={onPlay} contextTracks={tracks} onLike={onLike} onOpenArtist={onOpenArtist} />)}</div>
  </section>
}

export const HomeView = memo(function HomeView({ dynamicCatalogTracks = [], currentUser, library, liked = [], recentIds = [], playlists = [], tasteProfile, onPlayTrack, onStartRadio, onLike, onQueue, onOpenArtist, onPrefetch, onCreatePlaylist, onOpenPlaylist, onPlayPlaylist, onCreateRoom, onJoinCode, onBrowse, onNavigate }) {
  const [personal,setPersonal]=useState(false)
  const favorites=useMemo(()=>liked.map(id=>library[id]).filter(Boolean),[liked,library])
  const [mood, setMood] = useState('all')
  const live = useLiveMoodFeed(mood, tasteProfile)
  const recent = useMemo(() => recentIds.map(id => library[id]).filter(Boolean), [recentIds, library])
  const home = useYtHomeFeed({
    owner: currentUser?.id ?? currentUser?.handle ?? currentUser?.email ?? (typeof currentUser === "string" ? currentUser : null),
    profile: tasteProfile,
    recentTracks: recent,
    libraryTracks: useMemo(() => Object.values(library), [library]),
    liked,
  })
  const options = useMemo(() => ({ profile: tasteProfile, liked, recent: recentIds, mood }), [tasteProfile, liked, recentIds, mood])
  const catalog = useMemo(() => {
    return mergeMoodCatalog(
      [...live.tracks, ...home.quick, ...home.mixed, ...home.fresh],
      [...dynamicCatalogTracks, ...recent, ...liked.map(id=>library[id]).filter(Boolean)],
    ).filter(isMusicRecommendation)
  }, [recent, liked, library, live.tracks, home.quick, home.mixed, home.fresh, dynamicCatalogTracks])
  const ranked = useMemo(() => rankListenerTracks(catalog, options), [catalog, options])
  const quickPool = useMemo(() => {const pool=mergeMoodCatalog(mood==='all'?home.quick:[...live.tracks,...home.quick], []).filter(isMusicRecommendation);return mergeMoodCatalog(pool,Object.values(library)).slice(0,pool.length)}, [live.tracks, home.quick, library, mood])
  const discoveries = useMemo(() => {
    const known = new Set([...liked, ...recentIds])
    const artists = new Set([...favorites, ...recent].map(track => track.artist?.trim().toLowerCase()).filter(Boolean))
    const preferred = [], other = []
    for (const track of home.fresh.length ? home.fresh : ranked) {
      if (known.has(track.id)) continue
      const list = artists.has(track.artist?.trim().toLowerCase()) ? preferred : other
      list.push(track)
    }
    return [...preferred, ...other]
  }, [home.fresh, ranked, liked, recentIds, favorites, recent])
  const sections = useMemo(
    () => allocateHomeShelves(
      quickPool.length ? quickPool : ranked,
      home.familiar.length ? home.familiar : ranked,
      discoveries,
    ),
    [quickPool, home.familiar, discoveries, ranked],
  )
  const quickPicks = sections.quickPicks
  const radio = home.supermix.length ? home.supermix : quickPicks
  const guest = !currentUser || !recentIds.length
  const quickGrid = useRef(null), [quickPage, setQuickPage] = useState(0)
  const [desktopPages,setDesktopPages]=useState(()=>window.matchMedia('(min-width:1051px)').matches)
  useEffect(()=>{const media=window.matchMedia('(min-width:1051px)');const update=()=>setDesktopPages(media.matches);media.addEventListener('change',update);return()=>media.removeEventListener('change',update)},[])
  const pages = Math.max(1, Math.ceil(quickPicks.length / (desktopPages?8:4)))
  const quickIdentity=quickPicks.map(track=>track.id).join('|')
  useEffect(()=>{quickGrid.current?.scrollTo({left:0});if(quickPage)setQuickPage(0)},[quickIdentity])
  const movePage = direction => { const node = quickGrid.current; if (node) node.scrollTo({ left: (node.clientWidth + (desktopPages?16:14)) * ((quickPage + direction + pages) % pages), behavior: 'smooth' }) }
  const showcaseTracks = useMemo(() => {
    const seen = new Set()
    return [...radio, ...quickPicks, ...recent, ...ranked].filter((track) => {
      if (!track?.id || seen.has(track.id)) return false
      seen.add(track.id)
      return true
    }).slice(0, 10)
  }, [radio, quickPicks, recent, ranked])
  const playHero = track => onPlayTrack(track, [track, ...showcaseTracks.filter(item => item.id !== track.id)])
  // Buffer the first audible frame of the tracks the listener can see first.
  useEffect(() => {
    if (!onPrefetch) return undefined
    const queue = [...showcaseTracks.slice(0, 2), ...quickPicks.slice(0, 2)]
    const seen = new Set()
    const unique = queue.filter((track) => {
      if (!track?.id || seen.has(track.id)) return false
      seen.add(track.id)
      return true
    })
    const timers = unique.map((track, index) => setTimeout(() => onPrefetch(track), 500 * index))
    return () => timers.forEach(clearTimeout)
  }, [onPrefetch, showcaseTracks, quickPicks])
  const seeds = useMemo(()=>{
    const byArtist = new Map()
    for (const item of [...recent,...favorites,...radio]) {
      if (item.artist && !byArtist.has(item.artist)) byArtist.set(item.artist,item)
      if (byArtist.size===40) break
    }
    return Array.from(byArtist.values())
  },[recent,favorites,radio])
  const [stationIndex,setStationIndex]=useState(0)
  const seed=seeds[stationIndex % (seeds.length || 1)]
  const startStation=()=>seed && onStartRadio(seed,[seed,...ranked.filter(t=>t.id!==seed.id && t.artist===seed.artist).slice(0,4)])
  const firstName = currentUser?.name?.trim().split(/\s+/)[0] || 'music lover'
  const hour = new Date().getHours()
  const greeting = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening'
  const artists = topTasteLabels(tasteProfile?.artists, 2)
  const tint = HOME_MOODS.find(item => item.id === mood)?.tint || '#a78bfa'
  const mixes = [
    { title: 'My Supermix', subtitle: guest ? 'Your everyday mix' : 'Your favorites', tracks: radio },
    { title: 'Desi & Coke Studio Mix', subtitle: 'Coke Studio and desi classics', tracks: rankListenerTracks(catalog, { ...options, mood: 'sufi' }).slice(0, 16) },
    { title: 'Late Night Vibes', subtitle: 'Slow songs for late nights', tracks: rankListenerTracks(catalog, { ...options, mood: 'night' }).slice(0, 16) },
    { title: 'Discovery Mix', subtitle: 'Outside your usual rotation', tracks: home.fresh.length ? home.fresh.slice(0, 16) : radio },
  ]
  return <div className="home-view home-v2 home-v81" data-personal={personal} data-testid="home-v2" style={{ '--mood-tint': tint }}>

    <header className="mix-heading"><h1>{currentUser ? greeting + ', ' + firstName : 'Welcome to EchoSync'}</h1></header>
    <div key={String(personal)} className="board-transition">
    {personal ? <MixBoard label="My music">
      <MixShortcut tone="super" title="Favorites" count={favorites.length} unit="songs" icon={Heart} action={favorites.length?'Play likes':'Find songs'} onClick={()=>favorites.length?onPlayTrack(favorites[0],favorites):onBrowse()}/>
      <MixShortcut tone="spotlight" title="Playlists" count={playlists.length} unit="saved" icon={Music2} action="Open library" onClick={()=>onNavigate('library')}/>
      <MixShortcut tone="station" title="History" icon={Clock3} count={recent.length} unit="songs" action={recent.length?'Play recent':'Browse music'} onClick={()=>recent.length?onPlayTrack(recent[0],recent):onBrowse()}/>
      <MixShortcut tone="together" title="Create" icon={Plus} action="New playlist" onClick={onCreatePlaylist}/>
    </MixBoard> : <MixBoard label="Start listening">
      <MixPanel as="button" tone="super" disabled={!radio.length} onClick={() => onPlayTrack(radio[0], radio)}>
        <strong>Supermix <ArrowUpRight/></strong><span className="mix-count">{home.status==='loading' && !radio.length ? <i className="loading-count"/> : <><b>{radio.length}</b> tracks</>}</span>
        <Wave/>
        <span className="panel-action"><Play/> Play Supermix</span>
      </MixPanel>
      <MixPanel as="div" tone="spotlight">
        {showcaseTracks[0] && <Cover track={showcaseTracks[0]} size="spotlight-art"/>}
        <button type="button" className="panel-action spotlight-search" aria-label="Search songs and artists" onClick={onBrowse}>
          <Search aria-hidden="true"/><span>Search music</span><ChevronRight aria-hidden="true"/>
        </button>
        <div className="spot-list"><strong>Spotlight picks</strong>
          {showcaseTracks.slice(0,3).map(t=><button key={t.id} onClick={()=>playHero(t)}><Cover track={t} size=""/><span>{t.title}</span><Play size={14}/></button>)}
        </div>
      </MixPanel>
      <MixPanel tone="station">
        <strong>Artist radio</strong>
        {seeds.length>1 && <button className="station-change" aria-label="Change radio artist" onClick={()=>setStationIndex(i=>i+1)}><Shuffle size={16}/></button>}
        <span className="record" aria-hidden="true">{seed && <Cover track={seed} size="record-label"/>}</span>
        <span className="radio-seed" aria-live="polite">{seed?.artist || artists[0] || 'Finding artists'}</span>
        <button className="panel-action" disabled={!seed} onClick={startStation}><Play/> Artist & similar</button>
      </MixPanel>
      <MixPanel as="div" tone="together">
        <strong>Listen together <button aria-label="Browse rooms" onClick={()=>onNavigate("rooms")}><ArrowUpRight/></button></strong>
        <Radio className="signal" aria-hidden="true"/>
        <button className="panel-action" onClick={onCreateRoom}><Plus/> Create Room</button>
        <button className="join-code" onClick={onJoinCode}>Join by code</button>
      </MixPanel>
    </MixBoard>}
    </div>
    <div className="studio-tools">{!personal && <div className="home-chips" role="group" aria-label="Mood filters">{HOME_MOODS.map(item => <button key={item.id} className={`home-chip ${mood === item.id ? 'active' : ''}`} aria-pressed={mood === item.id} onClick={() => setMood(item.id)}>{item.label}{mood === item.id && live.status === 'loading' && <span className="mood-loading" aria-label="Loading fresh tracks" />}</button>)}</div>}
    <div className="board-switch" role="group" aria-label="Home shortcuts">
      <button aria-pressed={!personal} onClick={()=>setPersonal(false)}>Discover</button>
      <button aria-pressed={personal} onClick={()=>setPersonal(true)}>My music</button>
    </div>
    </div>
    {personal ? <div className="personal-shelves">
      <Shelf title="Listen again" subtitle="Recently played" tracks={recent.slice(0,16)} liked={liked} onPlay={onPlayTrack} onLike={onLike} onOpenArtist={onOpenArtist}/>
      <Shelf title="Liked songs" subtitle="Your favorites" tracks={favorites.slice(0,16)} liked={liked} onPlay={onPlayTrack} onLike={onLike} onOpenArtist={onOpenArtist}/>
      {(recent.length>0 || favorites.length>0) && <Shelf title="Fresh discoveries" subtitle="New to you" tracks={sections.fresh} liked={liked} onPlay={onPlayTrack} onLike={onLike} onOpenArtist={onOpenArtist}/>}
      {!recent.length && !favorites.length && <button className="text-btn" onClick={onBrowse}>Find your first song</button>}
    </div> : <>
    {live.status === 'error' && home.status === 'error' && <p className="mood-notice" role="status">Live picks are offline. Showing your saved rotation.</p>}
    <section className="home-section quick-picks-section"><div className="home-section-head"><div><h2>Quick picks</h2></div><div className="shelf-actions"><button className="text-btn" onClick={home.refresh} aria-label="Refresh Home recommendations">Refresh</button><button className="icon-btn" aria-label="Previous Quick picks page" disabled={pages<2} onClick={()=>movePage(-1)}><ChevronLeft/></button><button className="icon-btn" aria-label="Next Quick picks page" disabled={pages<2} onClick={()=>movePage(1)}><ChevronRight/></button></div></div>
      <div className="quick-grid" data-testid="quick-grid" ref={quickGrid} onScroll={e=>{const next=Math.round(e.currentTarget.scrollLeft/(e.currentTarget.clientWidth+(desktopPages?16:14)));if(next!==quickPage)setQuickPage(next)}}>{quickPicks.map(track=><UniversalTrackRow key={track.id} className="quick-card" track={track} tracks={quickPicks} onPlay={onPlayTrack} onLike={onLike} onQueue={onQueue} liked={liked.includes(track.id)} onOpenArtist={onOpenArtist} onPrefetch={onPrefetch}/>)}</div>
      <div className="quick-pagination"><span>Page {quickPage+1} of {pages}</span></div>
      {!quickPicks.length && home.status==='loading' && <div className="loading-tracks" role="status" aria-label="Loading songs">{[1,2,3,4].map(key=><i key={key}/>)}</div>}
      {!quickPicks.length && home.status!=='loading' && <p className="home-empty">Nothing here yet. Search for a song to start.</p>}
    </section>
    <Shelf title={guest ? 'Popular right now' : 'Listen again'} subtitle={guest ? 'Trending this week' : 'Recently played'} tracks={sections.familiar} liked={liked} onPlay={onPlayTrack} onLike={onLike} onOpenArtist={onOpenArtist} />
    <Shelf title="Mixed for you" subtitle="From your YouTube Music radio" tracks={home.mixed} liked={liked} onPlay={onPlayTrack} onLike={onLike} onOpenArtist={onOpenArtist} />
    <section className="home-section home-mixes"><div className="home-section-head"><div><h2>Mixes</h2></div></div><div className="mix-scroll">{mixes.map(mix => <button key={mix.title} className="home-mix-card" disabled={!mix.tracks.length} onClick={() => onPlayTrack(mix.tracks[0], mix.tracks)}><Collage tracks={mix.tracks} /><strong>{mix.title}</strong><span>{mix.subtitle}</span></button>)}</div></section>
    <Shelf title="Fresh discoveries" subtitle="New to you" tracks={sections.fresh} liked={liked} onPlay={onPlayTrack} onLike={onLike} onOpenArtist={onOpenArtist} />
    {liked.length > 0 && <Shelf title="Forgotten favorites" subtitle="Not played lately" tracks={ranked.filter(track => liked.includes(track.id) && !recentIds.includes(track.id)).slice(0, 12)} liked={liked} onPlay={onPlayTrack} onLike={onLike} onOpenArtist={onOpenArtist} />}
    </>}
    {playlists.length > 0 && <section className="home-section home-playlists"><div className="home-section-head"><h2>Your playlists</h2><button className="text-btn" onClick={onCreatePlaylist}><Plus size={16} /> New playlist</button></div><div className="playlist-grid">{playlists.map(playlist => <article className="home-playlist-item" key={playlist.id}><button onClick={() => onOpenPlaylist(playlist)}><Collage tracks={playlist.trackIds.map(id => library[id]).filter(Boolean)} /><strong>{playlist.name}</strong><span>{playlist.trackIds.length} tracks</span></button><button className="text-btn" disabled={!playlist.trackIds.length} onClick={() => onPlayPlaylist(playlist)}><Play size={16} /> Play playlist</button></article>)}</div></section>}
  </div>
})
HomeView.displayName = 'HomeView'
