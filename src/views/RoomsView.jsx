import { MixBoard, MixShortcut } from '../components/shared/MixBoard'
import { useRef, useMemo, useState } from 'react'
import { useSocial } from '../components/social/SocialContext.jsx'
import { Radio, Lock, Globe2, Headphones, KeyRound, UsersRound, Pencil, Trash2, RotateCcw, Search, X } from 'lucide-react'
import { AvatarStack } from '../components/shared/AvatarStack'

export function RoomsView({ onOpenLounge, rooms, library, currentRoom, currentUser, onJoin, onCreate, onJoinCode, onEditRoom, onDeleteRoom }) {
  const searchRef = useRef(null)
  const social = useSocial()
  const [query, setQuery] = useState('')
  const viewerId = currentUser?.id || ''
  const visibleRooms = useMemo(() => {
    const needle = query.trim().toLowerCase()
    return rooms.filter((room) => {
      const owners = [room.ownerId, room.createdBy, room.dj, room.leader].filter(Boolean)
      const isOwner = Boolean(viewerId && owners.includes(viewerId))
      const isMember = Boolean(viewerId && (room.members || []).includes(viewerId))
      // Private rooms never surface in the public directory for anyone else;
      // the creator keeps them in their saved list and invite codes still work.
      if ((room.private || room.isPrivate) && !isOwner && !isMember) return false
      if (!needle) return true
      const hostName = room.hostName || room.ownerName || ''
      const ownerHandle = room.ownerHandle || room.hostHandle || ''
      return [room.name, hostName, ownerHandle, room.vibe]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(needle))
    })
  }, [rooms, viewerId, query])

  return (
    <div className="rooms-view">
      <header className="mix-heading"><h1>Listening rooms</h1></header>
      <MixBoard label="Listening rooms">
        <MixShortcut tone="super" title="Rooms" count={visibleRooms.length} unit="rooms" icon={Search} action="Find rooms" onClick={()=>searchRef.current?.focus()}/>
        <MixShortcut tone="spotlight" title="Lounge" icon={UsersRound} action="Open chat" onClick={onOpenLounge}/>
        <MixShortcut tone="station" title="Invitation" icon={KeyRound} action="Join with code" onClick={onJoinCode}/>
        <MixShortcut tone="together" title="Host" icon={Radio} action="Start a room" className="create-room-card" onClick={onCreate}/>
      </MixBoard>

      <div className="rooms-search" role="search">
        <Search size={15} aria-hidden="true" />
        <input ref={searchRef}
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search rooms or hosts"
          aria-label="Search rooms by room name, host name, or username"
          data-testid="rooms-search"
        />
        {query && (
          <button type="button" className="rooms-search-clear" onClick={() => setQuery('')} aria-label="Clear room search">
            <X size={14} />
          </button>
        )}
      </div>

      {!rooms.length && <div className="rooms-empty-banner" role="status">No rooms yet. Start one above, or join with a code.</div>}
      {Boolean(rooms.length) && !visibleRooms.length && (
        <div className="rooms-empty-banner" role="status">No rooms match “{query.trim()}”.</div>
      )}
      <div className="rooms-grid">
        {visibleRooms.map((room) => {
          const firstCover = room.trackIds.map((id) => library[id]?.cover).find(Boolean)
          const members = room.members || []
          const saved = members.length === 0
          const owned = Boolean(currentUser?.id && (room.ownerId || room.createdBy) === currentUser.id)
          const joined = currentRoom && room.id === currentRoom.id
          const host = room.hostName || room.ownerHandle || ''
          return (
            <div
              key={room.id}
              className="room-card"
              style={{ '--rc1': room.c1, '--rc2': room.c2 }}
              role="button"
              tabIndex={0}
              onClick={() => onJoin(room)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' || event.key === ' ') {
                  event.preventDefault()
                  onJoin(room)
                }
              }}
            >
              {firstCover && <img src={firstCover} alt="" />}
              <div className="rc-top">
                <span className={`rc-live ${saved ? 'saved' : ''}`}><span className="live-dot" /> {saved ? 'SAVED' : 'LIVE'}</span>
                {room.private
                  ? <span className="rc-private"><Lock size={9} /> Private</span>
                  : <span className="rc-public"><Globe2 size={9} /> Public</span>}
                <span className="rc-listeners">{saved ? 'No one inside · Rejoin anytime' : `${members.length} in the room`}</span>
              </div>
              <h2 className="rc-title">{room.name}</h2>
              {host && <button className="rc-host" onClick={event=>{event.stopPropagation();social.openProfile(room.ownerId || room.createdBy || room.dj)}}>{room.ownerHandle || host}{room.ownerHandle && room.hostName ? ` · ${host}` : ''}</button>}
              <p className="rc-sub">{room.tagline}</p>
              <div className="rc-foot">
                <AvatarStack ids={members} size="xs" max={3} />
                <span>{saved ? 'Saved room' : `${members.length} member${members.length === 1 ? '' : 's'}`}</span>
                <span className="rc-join"><Headphones size={11} /> {joined ? 'You’re here' : saved ? (owned ? 'Rejoin as Admin' : 'Join room') : 'Join room'}</span>
              </div>
              {owned && (
                <div className="rc-owner-actions" onClick={(event) => event.stopPropagation()}>
                  {!joined && (
                    <button type="button" className="rc-owner-btn" onClick={() => onJoin(room)}>
                      <RotateCcw size={11} /> Rejoin
                    </button>
                  )}
                  <button type="button" className="rc-owner-btn" aria-label={`Edit ${room.name}`} onClick={() => onEditRoom?.(room)}>
                    <Pencil size={11} /> Edit room
                  </button>
                  <button type="button" className="rc-owner-btn danger" aria-label={`Delete ${room.name}`} onClick={() => onDeleteRoom?.(room)}>
                    <Trash2 size={11} /> Delete room
                  </button>
                </div>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}
