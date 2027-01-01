import { UniversalTrackRow } from '../components/ui/UniversalTrackRow.jsx'
import { distinctAlbum } from '../core/songDisplay.js'
import { useEffect, useMemo, useState } from 'react'
import {
  ArrowLeft,
  Disc3,
  Play,
  Radio,
  Share2,
  Sparkles,
  Users,
} from 'lucide-react'
import { fetchYtArtist, fetchYtSearch } from '../lib/appServices.js'

const WIDE_SIZE = '=w1280-h532-l90-rj'
const SQUARE_SIZE = '=w544-h544-l90-rj'

function wideArtwork(url = '') {
  const raw = String(url || '').trim()
  if (!raw || !/googleusercontent\.com|ytimg\.com/.test(raw)) return raw
  if (/=w\d+-h\d+/.test(raw)) return raw.replace(/=w\d+-h\d+[^?]*$/, WIDE_SIZE)
  return `${raw}${WIDE_SIZE}`
}

function squareArtwork(url = '') {
  const raw = String(url || '').trim()
  if (!raw || !/googleusercontent\.com|ytimg\.com/.test(raw)) return raw
  if (/=w\d+-h\d+/.test(raw)) return raw.replace(/=w\d+-h\d+[^?]*$/, SQUARE_SIZE)
  return `${raw}${SQUARE_SIZE}`
}

function shuffleList(list) {
  const next = [...list]
  for (let index = next.length - 1; index > 0; index -= 1) {
    const swap = Math.floor(Math.random() * (index + 1))
    ;[next[index], next[swap]] = [next[swap], next[index]]
  }
  return next
}

function ArtistHeroSkeleton({ onBack }) {
  return (
    <div className="artist-page" data-testid="artist-profile">
      <div className="artist-hero is-loading">
        <button className="profile-back" onClick={onBack}><ArrowLeft /> Back</button>
        <div className="artist-hero-content">
          <span className="artist-kicker">Artist</span>
          <span className="artist-skeleton-line title" />
          <span className="artist-skeleton-line short" />
          <span className="artist-skeleton-line" />
        </div>
      </div>
    </div>
  )
}

export function ArtistProfileView({
  onTitle,
  profile,
  library,
  liked = [],
  onBack,
  onOpenArtist,
  onOpenAlbum,
  onPlay,
  onQueue,
  onLike,
  showToast,
}) {
  const [artist, setArtist] = useState(null)
  const [status, setStatus] = useState('loading')
  const [attempt,retry] = useState(0)
  const [expanded, setExpanded] = useState(false)
  const [catalog, setCatalog] = useState([])
  const [showAll, setShowAll] = useState(false)
  const key = `${profile?.browseId || ''}:${profile?.slug || ''}:${profile?.name || ''}`

  useEffect(() => {
    let cancelled = false
    setArtist(null)
    setCatalog([])
    setStatus('loading')
    setExpanded(false)
    setShowAll(false)
    fetchYtArtist({ browseId: profile?.browseId, name: profile?.name })
      .then((data) => {
        if (cancelled) return
        if (data?.name) {
          setArtist(data)
          fetchYtSearch(data.name, 50).then(items=>{
            if (!cancelled) setCatalog(items)
          }).catch(()=>{})
          setStatus('ready')
        } else {
          setStatus('error')
        }
      })
      .catch(() => {
        if (!cancelled) setStatus('error')
      })
    return () => { cancelled = true }
  }, [key,attempt])

  const name = artist?.name || profile?.name || 'Artist'
  useEffect(()=>{if(artist?.name)onTitle?.(artist.name)},[artist?.name,onTitle])
  const localTracks = useMemo(() => {
    if (status === 'loading' || !name) return []
    const target = name.trim().toLowerCase()
    return [...catalog,...Object.values(library || {})].filter(track => {
      if (!track?.id || track.id === 'empty') return false
      const credits = Array.isArray(track.artists) ? track.artists : []
      return credits.some(credit => credit?.browseId && credit.browseId === (artist?.browseId || profile?.browseId)) ||
        [...(track.artist || "").split(/,\s*/),...credits.map(credit=>credit?.name)].some(label=>typeof label==='string' && label.trim().toLowerCase()===target)
    })
  }, [status,catalog,library,name,artist?.browseId,profile?.browseId])
  const songs = useMemo(() => {
    const seen = new Set()
    return [...(artist?.songs || []), ...localTracks].filter(song=>{
      const id = song.youtubeVideoId || song.videoId || song.id
      if (!id || seen.has(id)) return false
      seen.add(id)
      return true
    })
  }, [artist,localTracks])
  const albums = artist?.albums || []
  const related = artist?.relatedArtists || []
  const banner = wideArtwork(artist?.banner || artist?.avatar || '')
  const bio = artist?.bio || artist?.description || ''
  const subscribers = artist?.subscribers || 'Artist on YouTube Music'
  const shownSongs = showAll ? songs : songs.slice(0, 10)
  const canPlay = songs.length > 0

  const shareUrl = useMemo(() => {
    if (typeof window === 'undefined') return `/artist/${profile?.slug || ''}`
    return `${window.location.origin}/artist/${encodeURIComponent(profile?.slug || '')}${profile?.browseId ? `?id=${encodeURIComponent(profile.browseId)}` : ''}`
  }, [profile?.slug, profile?.browseId])

  const startShuffle = () => {
    if (!canPlay) return
    const shuffled = shuffleList(songs)
    onPlay?.(shuffled[0], shuffled)
  }

  const startRadio = () => {
    if (!canPlay) return
    onPlay?.(songs[0], songs.slice(0,3), { radio: true })
  }

  const share = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl)
      showToast?.('Artist link copied')
    } catch {
      showToast?.('Could not copy the artist link')
    }
  }

  if (status === 'loading') return <ArtistHeroSkeleton onBack={onBack} />

  return (
    <div className="artist-page" data-testid="artist-profile">
      <section className="artist-hero" style={banner ? { '--artist-banner': `url("${banner}")` } : undefined}>
        {banner && <div className="artist-hero-art" aria-hidden="true" />}
        <div className="artist-hero-melt" aria-hidden="true" />
        <button className="profile-back" onClick={onBack} data-testid="profile-back"><ArrowLeft /> Back</button>
        <div className="artist-hero-content">
          <span className="artist-kicker"><Sparkles size={12} /> Artist</span>
          <h1 className="artist-name">
            {name}

          </h1>
          <p className="artist-subscribers">{status === 'error' ? 'From your library' : subscribers}</p>
          {status === "error" && localTracks.length > 0 && <button className="text-btn" onClick={()=>retry(n=>n+1)}>Reload artist</button>}
          {bio && (
            <div className={`artist-bio-wrap ${expanded ? 'expanded' : ''}`}>
              <p className="artist-bio">{bio}</p>
              {bio.length > 150 && (
                <button className="artist-bio-toggle" onClick={() => setExpanded((value) => !value)}>
                  {expanded ? 'Show less' : 'Read more'}
                </button>
              )}
            </div>
          )}
          <div className="artist-actions">
            <button className="artist-action primary" onClick={startShuffle} disabled={!canPlay}>
              <Play /> Shuffle
            </button>
            <button className="artist-action glass" onClick={startRadio} disabled={!canPlay}>
              <Radio /> Start radio
            </button>
            <button className="artist-action glass" onClick={share}>
              <Share2 /> Share
            </button>
          </div>
        </div>
      </section>

      {status === 'error' && !canPlay ? (
        <div className="artist-body">
          <div className="profile-empty" role="status">
            <Disc3 />
            <h2>We couldn't load this artist right now.</h2>
            <button className="text-btn" onClick={()=>retry(n=>n+1)}>Try again</button>
          </div>
        </div>
      ) : (
        <div className="artist-body">
          {songs.length > 0 && (
            <section className="profile-section" aria-label={`Songs by ${name}`}>
              <div className="profile-section-head">
                <h2>Songs</h2>
                {songs.length > 10 && (
                  <button className="profile-show-all" onClick={() => setShowAll((value) => !value)}>
                    {showAll ? 'Show less' : `Show all ${songs.length}`}
                  </button>
                )}
              </div>
              <div className="artist-song-list">
                {shownSongs.map(song=><UniversalTrackRow key={song.id} className="artist-song-row" track={song} tracks={songs} onPlay={onPlay} onLike={onLike} onQueue={onQueue} onOpenArtist={onOpenArtist} liked={liked.includes(song.id)} detail={<span className="artist-song-album">{distinctAlbum(song)}</span>}/>)}
              </div>
            </section>
          )}

          {albums.length > 0 && (
            <section className="profile-section" aria-label={`Albums and singles by ${name}`}>
              <div className="profile-section-head"><h2>Albums &amp; singles</h2></div>
              <div className="artist-album-row">
                {albums.map((album) => (
                  <button
                    key={album.browseId || album.name}
                    className="artist-album-card"
                    onClick={() => onOpenAlbum?.(album)}
                    aria-label={`Open ${album.name}`}
                  >
                    <span
                      className="artist-album-art"
                      style={album.cover ? { backgroundImage: `url("${squareArtwork(album.cover)}")` } : undefined}
                    >
                      {!album.cover && <Disc3 />}
                      <span className="artist-album-play"><Play /></span>
                    </span>
                    <strong title={album.name}>{album.name}</strong>
                    <small>{[...new Set([album.year, album.type || 'Album'].filter(Boolean).flatMap(value=>String(value).split(' · ')))].join(' · ')}</small>
                  </button>
                ))}
              </div>
            </section>
          )}

          {related.length > 0 && (
            <section className="profile-section" aria-label={`Artists similar to ${name}`}>
              <div className="profile-section-head">
                <h2>Fans might also like</h2>
                <span className="profile-section-count"><Users size={13} /> {related.length}</span>
              </div>
              <div className="artist-related-row">
                {related.map((entry) => (
                  <button
                    key={entry.browseId || entry.name}
                    className="artist-related-card"
                    onClick={() => onOpenArtist?.({ name: entry.name, browseId: entry.browseId })}
                    aria-label={`Open ${entry.name}`}
                  >
                    <span
                      className="artist-related-avatar"
                      style={entry.avatar ? { backgroundImage: `url("${squareArtwork(entry.avatar)}")` } : undefined}
                    >
                      {!entry.avatar && <Users />}
                    </span>
                    <strong>{entry.name}</strong>
                    <small>{entry.subscribers || 'Artist'}</small>
                  </button>
                ))}
              </div>
            </section>
          )}

          {songs.length === 0 && albums.length === 0 && related.length === 0 && (
            <div className="profile-empty" role="status">
              <Disc3 />
              <h2>No songs found yet.</h2>
              <p>Try another artist or search for their latest release.</p>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
