import { UniversalTrackRow } from '../components/ui/UniversalTrackRow.jsx'
import { distinctAlbum } from '../core/songDisplay.js'
import { getSupabaseClient } from '../lib/supabaseClient.js'
import { useEffect, useMemo, useState } from 'react'
import {
  ArrowLeft,

  Headphones,
  ListMusic,
  Lock,

  Play,
  Radio,
  Settings,
  Share2,
  UserPlus,
  Users,
} from 'lucide-react'
import { ArtistLinks } from '../components/ArtistLinks.jsx'
import { Avatar } from '../components/Avatar'
import { Cover } from '../components/Cover'
import { displayNameFromHandle } from '../lib/appServices.js'
import { normalizeHandle } from '../lib/router.js'

function uniqueTracks(list) {
  const seen = new Set()
  return list.filter((track) => {
    if (!track?.id || seen.has(track.id)) return false
    seen.add(track.id)
    return true
  })
}

function ChannelSongs({ title, tracks, liked, onPlay, onQueue, onLike, onOpenArtist, empty }) {
  if (!tracks.length) {
    return empty ? (
      <section className="profile-section" aria-label={title}>
        <div className="profile-section-head"><h2>{title}</h2></div>
        <p className="channel-empty-note">{empty}</p>
      </section>
    ) : null
  }
  return (
    <section className="profile-section" aria-label={title}>
      <div className="profile-section-head"><h2>{title}</h2><span className="profile-section-count"><Headphones size={13} /> {tracks.length}</span></div>
      <div className="channel-song-list">
        {tracks.map(song=><UniversalTrackRow key={song.id} className="channel-song-row" track={song} tracks={tracks} onPlay={onPlay} onLike={onLike} onQueue={onQueue} onOpenArtist={onOpenArtist} liked={liked.includes(song.id)} detail={<span className="channel-song-album">{distinctAlbum(song)}</span>}/>)}
      </div>
    </section>
  )
}

function PlaylistCard({ playlist, onPlay }) {
  const [first] = playlist.tracks || []
  const locked = playlist.visibility === 'private'
  return (
    <article className="channel-playlist-card">
      <span className="channel-playlist-cover">
        {first ? <Cover track={first} size="" /> : <MusicPlaceholder />}
        {locked && <span className="channel-playlist-lock"><Lock size={12} /> Private</span>}
      </span>
      <strong>{playlist.name}</strong>
      <small>{playlist.tracks?.length || 0} {(playlist.tracks?.length || 0) === 1 ? 'song' : 'songs'}</small>
      <button
        type="button"
        className="channel-playlist-play"
        disabled={!playlist.tracks?.length}
        onClick={() => onPlay?.(playlist)}
      >
        <Play /> Play
      </button>
    </article>
  )
}

function MusicPlaceholder() {
  return <span className="channel-playlist-placeholder"><ListMusic /></span>
}

export function UserProfileView({
  onTitle,
  profile,
  currentUser,
  members = {},
  rooms = [],
  playlists = [],
  library = {},
  liked = [],
  recentIds = [],
  track,
  profileFor,
  onBack,
  onPlay,
  onQueue,
  onLike,
  onJoinRoom,
  onOpenSettings,
  onOpenArtist,
  onInvite,
  showToast,
}) {
  const handle = normalizeHandle(profile?.handle || '')
  const localMember = useMemo(() => {
    const directory = Object.values(members || {}).filter(Boolean)
    return directory.find((entry) => normalizeHandle(entry.handle) === handle)
      || (normalizeHandle(currentUser?.handle) === handle ? currentUser : null)
  }, [members, currentUser, handle])

  const [lookup,setLookup] = useState(null)
  const [attempt,retry] = useState(0)
  useEffect(()=>{
    if (!handle || localMember) return
    let active = true
    setLookup(null)
    async function findMember() {
      const client = await getSupabaseClient()
      if (!client) throw new Error('Directory unavailable')
      const {data,error} = await client.from('profile_directory').select('id,username,display_name,privacy_settings').eq('username',handle).maybeSingle()
      if (error) throw error
      if (active) setLookup({handle,member:data && {id:data.id,handle:data.username,name:data.display_name || handle,allowInvites:data.privacy_settings?.allowInvites}})
    }
    findMember().catch(()=>{if(active)setLookup({handle,error:true})})
    return ()=>{active=false}
  },[localMember,handle,attempt])
  const result = lookup?.handle === handle ? lookup : null
  const member = localMember || result?.member
  const isOwn = Boolean(currentUser && (member?.id === currentUser.id || normalizeHandle(currentUser.handle) === handle))
  const userId = member?.id || (isOwn ? currentUser?.id : '') || ''
  const live = useMemo(() => {
    if (!userId || !profileFor) return null
    try { return profileFor(userId) } catch { return null }
  }, [userId, profileFor])

  const name = member?.name || displayNameFromHandle(handle)
  useEffect(()=>{onTitle?.(name)},[name,onTitle])
  const avatar = member || { name, handle, initials: name.slice(0, 2).toUpperCase(), av1: '#7c5cff', av2: '#31d7c6' }
  const bio = member?.bio

  const rotation = useMemo(() => {
    if (isOwn) return uniqueTracks([...recentIds, ...liked].map((id) => library[id]).filter(Boolean)).slice(0, 10)
    return uniqueTracks(live?.rotation || []).slice(0, 10)
  }, [isOwn, recentIds, liked, library, live])

  const channelPlaylists = useMemo(() => {
    if (isOwn) {
      return playlists.map((playlist) => ({
        ...playlist,
        tracks: (playlist.trackIds || []).map((id) => library[id]).filter(Boolean),
      }))
    }
    return (live?.playlists || []).filter(item=>item.visibility!=='private').map((playlist) => ({ ...playlist, tracks: playlist.tracks || [] }))
  }, [isOwn, playlists, library, live])

  const hostedRooms = useMemo(() => {
    if (!userId) return []
    return rooms.filter((room) => {
      if (!room || room.private || room.isPrivate) return false
      const owner = room.ownerId || room.createdBy || room.dj
      return owner === userId
    })
  }, [rooms, userId])

  const activity = isOwn
    ? (track && track.id !== 'empty' ? track : null)
    : (live?.activity || null)

  const stats = [
    { label: 'Playlists', value: channelPlaylists.length },
    ...(isOwn || live?.likedCount != null ? [{ label: 'Liked songs', value: isOwn ? liked.length : live.likedCount }] : []),
    { label: 'Rooms hosted', value: hostedRooms.length },
  ]

  const share = async () => {
    const url = typeof window === 'undefined'
      ? `/@${handle}`
      : `${window.location.origin}/@${encodeURIComponent(handle)}`
    try {
      await navigator.clipboard.writeText(url)
      showToast?.('Channel link copied')
    } catch {
      showToast?.('Could not copy the channel link')
    }
  }

  if (!handle || (!member && !isOwn)) {
    return (
      <div className="channel-page" data-testid="user-profile">
        <div className="channel-header">
          <button className="profile-back" onClick={onBack} data-testid="profile-back"><ArrowLeft /> Back</button>
          <div className="profile-empty" role="status">
            <Users />
            {!result && handle ? <div className="profile-placeholder" aria-label="Loading profile"/> :
              <><h2>{result?.error ? 'Couldn’t load profile' : 'Channel unavailable'}</h2>
              {handle && <button className="text-btn" onClick={()=>retry(n=>n+1)}>Try again</button>}</>}
          </div>
        </div>
      </div>
    )
  }

  return (
    <div
      className="channel-page"
      data-testid="user-profile"
      style={{ '--channel-av1': avatar.av1 || '#7c5cff', '--channel-av2': avatar.av2 || '#31d7c6' }}
    >
      <header className="channel-header">
        <div className="channel-wash" aria-hidden="true" />
        <button className="profile-back" onClick={onBack} data-testid="profile-back"><ArrowLeft /> Back</button>
        <div className="channel-identity">
          <span className="channel-avatar">
            <Avatar member={avatar} />
            {member?.online && <i className="channel-online" />}
          </span>
          <div className="channel-copy">
            <h1 className="channel-name">
              {name}

            </h1>
            <span className="channel-handle-pill">@{handle}</span>
            {bio && <p className="channel-bio">{bio}</p>}
            <div className="channel-stats">
              {stats.map((stat) => (
                <span key={stat.label}><b>{stat.value}</b> {stat.label}</span>
              ))}
            </div>
          </div>
        </div>

        <div className="channel-actions">
          {isOwn ? <button className="channel-action primary" onClick={onOpenSettings}><Settings/> Settings</button> : member?.allowInvites !== false && <button className="channel-action primary" onClick={()=>onInvite?.(member)}><UserPlus/> Invite</button>}
          <button className="channel-action glass" onClick={share}><Share2 /> Share</button>
        </div>
      </header>

      {activity && (
        <div className="channel-live" data-testid="channel-live">
          <Cover track={activity} size="activity-cover" />
          <div className="activity-copy">
            <span className="channel-live-label"><i className="channel-live-dot" /> Listening now</span>
            <strong>{activity.title}</strong>
            <small><ArtistLinks track={activity} onOpenArtist={onOpenArtist} /></small>
          </div>
          <button className="channel-live-play" onClick={() => onPlay?.(activity, [activity], { radio: true })}><Play /> Listen along</button>
        </div>
      )}


      <div className="channel-body">
        <ChannelSongs
          title="Songs on repeat"
          tracks={rotation}
          liked={liked}
          onPlay={onPlay}
          onQueue={onQueue}
          onLike={onLike}
          onOpenArtist={onOpenArtist}
          empty={isOwn ? 'Play a few songs and your repeat rotation appears here.' : 'No public listening activity right now.'}
        />

        <section className="profile-section" aria-label={isOwn ? "Your playlists" : "Public playlists"}>
          <div className="profile-section-head">
            <h2>{isOwn ? 'Your playlists' : 'Public playlists'}</h2>
            <span className="profile-section-count"><ListMusic size={13} /> {channelPlaylists.length}</span>
          </div>
          {channelPlaylists.length ? (
            <div className="channel-playlist-row">
              {channelPlaylists.map((playlist) => (
                <PlaylistCard
                  key={playlist.id || playlist.name}
                  playlist={playlist}
                  onPlay={(item) => {
                    const tracks = item.tracks || []
                    if (tracks[0]) onPlay?.(tracks[0], tracks)
                  }}
                />
              ))}
            </div>
          ) : (
            <p className="channel-empty-note">{isOwn ? 'Create a playlist and share it from your channel.' : 'No public playlists shared yet.'}</p>
          )}
        </section>

        <section className="profile-section" aria-label="Listening rooms">
          <div className="profile-section-head">
            <h2>Listening rooms</h2>
            <span className="profile-section-count"><Radio size={13} /> {hostedRooms.length}</span>
          </div>
          {hostedRooms.length ? (
            <div className="channel-room-row">
              {hostedRooms.map((room) => (
                <article className="channel-room-card" key={room.id}>
                  <span className="channel-room-glyph" style={{ '--room-accent': room.accent || avatar.av1 }}>
                    <Radio />
                  </span>
                  <div>
                    <strong>{room.name}</strong>
                    <small>{room.members?.length || 0} {(room.members?.length || 0) === 1 ? 'listener' : 'listeners'} · {(room.trackIds || []).length} songs</small>
                  </div>
                  <button className="channel-room-join" onClick={() => onJoinRoom?.(room)}>
                    <Play /> Join
                  </button>
                </article>
              ))}
            </div>
          ) : (
            <p className="channel-empty-note">{isOwn ? 'Host a room and it will show up on your channel.' : 'No public rooms hosted right now.'}</p>
          )}
        </section>
      </div>
    </div>
  )
}
