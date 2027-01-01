import { getPreloadedTrack } from '../services/preloadManager.js'
import { isFreshLoungeMessage } from '../core/loungeExpiry.js'
import { createRealtimeTransport } from '../cloud/realtimeTransport.js'
import {
  loadRoomStateSnapshot,
  SEED_BY_ID,
  writeStorage,
  ROOM_STATE_KEY,
  normalizeLoungeMessage,
  rememberBoundedId,
  LOUNGE_TYPING_MS,
  normalizeRoom,
} from '../lib/appServices.js'
import { getLiveRoomPosition, computeMemberDrift } from '../core/roomSyncMath.js'
import { recordRoomDrift } from '../services/networkMonitor'
import { useEffect, useRef } from 'react'
import { commandStamp, compareCommands, driftCorrection } from '../core/roomCommandPolicy.js'
import { resetRoomTelemetry } from '../state/playbackStore'
import { ROLE_COPY } from '../components/shared/roomRoles'

export function useRoomSync({
  state: {
    setIsPlaying,
    setJoinPill,
    setBuffering,
    setActiveRoomId,
    setCurrentByRoom,
    setSeekSignal,
    setDuration,
    setView,
    activeRoomId,
    currentUserId,
    showActivity,
    setInvites,
    setLoungeTyping,
    setRooms,
    setMessages,
    setUnreadRoomCounts,
    setRemoteVoice,
    setTyping,
  },
  refs: {
    channelRef,
    tabIdRef,
    roomClockRef,
    libraryRef,
    activeRoomRef,
    currentIndexRef,
    roomQueueRef,
    audioRef, youtubeRef,
    sleepPausedRef,
    isPlayingRef,
    viewRef,
    pendingSeekRef,
    roomsRef,
    hasInteractedRef,
    currentUserRef,
    receivedLoungeIdsRef,
    loungeTypingClearRef,
    soloSnapshotRef,
    soloResumeRef,
    receivedChatIdsRef,
    chatOpenRef,
    memberIndexRef,
    remoteVoiceTimersRef,
    typingClearRef,
    canControlRef,
    roomControlRef,
  },
  model: {
    roomPlaybackActive,
  },
  actions: {
    handleSocialEvent, acceptRoomInvite,
    handleCloudEvent,
    getPlaybackTime,
    updatePlaybackProgress,
    ensurePlayable,
    beginPlayback,
    showToast, notifyRoleRequest,
    rememberLoungeUnread,
    upsertLoungeMessage,
    applyLoungeReaction,
    removeLoungeMessage,
    clearRoomPreview,
    rememberRoomUnread,
    markRemoteVoice,
    pushRemoteAudioChunk,
    stopRemoteAudio,
  },
}) {
  const lastAppliedVersionRef = useRef({})
  const localActionGraceUntilRef = useRef({})
  const joinTimerRef = useRef(null)
  useEffect(() => () => clearTimeout(joinTimerRef.current), [])
  const nudgeTimerRef = useRef(null)
  const lastHeartbeatRef = useRef(0)
  function nextCommand(roomId) {
    const previous = lastAppliedVersionRef.current[roomId]
    const stamp = { stateVersion: Math.max(Date.now(), commandStamp(previous).version + 1), lastActorId: currentUserRef.current?.id || tabIdRef.current }
    lastAppliedVersionRef.current[roomId] = stamp
    localActionGraceUntilRef.current[roomId] = Date.now() + 2500
    roomClockRef.current = { ...roomClockRef.current, ...stamp }
    return stamp
  }
  function acceptCommand(data) {
    const roomId = data.roomId || data.room?.id
    const previous = lastAppliedVersionRef.current[roomId]
    const order = previous ? compareCommands(data, previous) : 1
    if (order < 0 || (order === 0 && Number(data.ts) < Number(previous.ts))) return false
    if (data.heartbeat && order === 0 && (Date.now() < (localActionGraceUntilRef.current[roomId] || 0) || (previous && commandStamp(data).actor !== commandStamp(previous).actor))) return false
    lastAppliedVersionRef.current[roomId] = data
    return true
  }
  useEffect(() => () => {
    clearTimeout(nudgeTimerRef.current)
    clearTimeout(typingClearRef.current)
    if (audioRef.current) audioRef.current.playbackRate = 1
  }, [activeRoomId])
  useEffect(() => { setTyping({}) }, [activeRoomId])
  function broadcastRoom(room) {
    if (!room) return
    const previous = roomsRef.current.find(item => item.id === room.id)
    const roleChanged = JSON.stringify(previous?.roles) !== JSON.stringify(room.roles)
    const stamp = nextCommand(room.id)
    const next = { ...room, ...stamp }
    roomsRef.current = roomsRef.current.map(item => item.id === next.id ? next : item)
    setRooms(items => items.map(item => item.id === next.id ? next : item))
    channelRef.current?.postMessage({ type: roleChanged ? 'ROLE_UPDATE' : 'room-updated', command: roleChanged ? 'ROLE_CHANGE' : 'QUEUE_UPDATE', sender: tabIdRef.current, roomId: room.id, room: next, ...stamp })
  }

  function scheduleRoomSync(roomId) {
    clearTimeout(joinTimerRef.current)
    joinTimerRef.current = setTimeout(() => requestRoomSync(roomId), 140)
  }

  function requestRoomSync(roomId, { reconnect = false } = {}) {
    if (!roomId || activeRoomRef.current !== roomId) return
    channelRef.current?.postMessage({
      type: 'join-sync-request',
      roomId,
      sender: tabIdRef.current,
      ts: Date.now(),
    })
    if (reconnect) {
      channelRef.current?.refreshClock?.(roomId)
      return
    }
    const stored = loadRoomStateSnapshot()
    if (stored?.roomId === roomId && stored.ts && Date.now() - stored.ts < 15000) {
      applyRemoteState(stored)
    }
  }

  function setRoomClock(patch = {}) {
    const previous = patch.roomId && patch.roomId !== roomClockRef.current?.roomId
      ? {}
      : roomClockRef.current || {}
    roomClockRef.current = {
      ...previous,
      ...patch,
      updatedAt: patch.updatedAt ?? Date.now(),
    }
    return roomClockRef.current
  }

  function roomClockTime(clock = roomClockRef.current) {
    return getLiveRoomPosition(clock, Date.now())
  }

  function roomTrackDuration(clock = roomClockRef.current) {
    const item = libraryRef.current[clock?.trackId] || SEED_BY_ID[clock?.trackId]
    return Number(item?.duration) || 0
  }

  function syncRoomClockFromPlayback(overrides = {}) {
    if (sleepPausedRef.current) return roomClockRef.current
    const roomId = activeRoomRef.current
    if (!roomId) return null
    const index = currentIndexRef.current
    const clock = roomClockRef.current
    const trackId = roomQueueRef.current[index] || null
    const wallTime = roomClockTime(clock)
    const audio = audioRef.current
    const liveTime = getPlaybackTime()
    const sameTrack = Boolean(clock?.trackId && clock.trackId === trackId)
    const ready = Boolean(youtubeRef.current?.ready || (audio && Number.isFinite(audio.duration) && audio.duration > 0 && audio.readyState >= 2))
    const closeToWall = clock?.isPlaying
      ? Math.abs(liveTime - wallTime) <= 2
      : liveTime > 0
    const trusted = sameTrack && ready && (wallTime < 1 || closeToWall)
    return setRoomClock({
      roomId,
      index,
      trackId,
      time: trusted ? liveTime : wallTime,
      isPlaying: isPlayingRef.current,
      ...overrides,
    })
  }

  function suspendRoomPlayback() {
    if (!activeRoomRef.current) return null
    const clock = Boolean(activeRoomRef.current) ? syncRoomClockFromPlayback() : roomClockRef.current
    audioRef.current?.pause()
    youtubeRef.current?.pauseVideo()
    setIsPlaying(false)
    setJoinPill(null)
    setBuffering(false)
    return clock
  }

  function resumeRoomOnEntry(roomId = activeRoomRef.current) {
    sleepPausedRef.current = false
    if (!roomId) return
    activeRoomRef.current = roomId
    setActiveRoomId(roomId)
    let clock = roomClockRef.current
    if (clock?.roomId !== roomId) {
      clock = setRoomClock({
        roomId,
        index: 0,
        trackId: roomQueueRef.current[0] || null,
        time: 0,
        isPlaying: false,
      })
    }
    const index = Math.max(0, Math.min(Number(clock.index) || 0, Math.max(0, roomQueueRef.current.length - 1)))
    const itemId = roomQueueRef.current[index]
    const item = libraryRef.current[itemId] || SEED_BY_ID[itemId]
    const target = roomClockTime(clock)
    setCurrentByRoom((previous) => ({ ...previous, [roomId]: index }))
    pendingSeekRef.current = target
    setSeekSignal((value) => value + 1)
    updatePlaybackProgress(target)
    setDuration(Number(item?.duration) || 0)
    setIsPlaying(Boolean(clock.isPlaying))
    if (clock.isPlaying) setJoinPill(null)
    setView('room')
    viewRef.current = 'room'
    scheduleRoomSync(roomId)
  }

  function advanceRoomClock({ broadcast = true } = {}) {
    const roomId = activeRoomRef.current
    if (!roomId || roomClockRef.current.lastActorId !== currentUserRef.current?.id) return false
    const room = roomsRef.current.find((candidate) => candidate.id === roomId)
    const ids = room?.trackIds || roomQueueRef.current || []
    const clock = roomClockRef.current
    if (!ids.length) {
      setRoomClock({ roomId, index: 0, trackId: null, time: 0, isPlaying: false })
      if (Boolean(activeRoomRef.current)) setIsPlaying(false)
      if (broadcast) announce({ index: 0, time: 0, isPlaying: false })
      return false
    }
    const current = Math.max(0, Math.min(Number(clock.index) || 0, ids.length - 1))
    const nextIndex = current + 1
    if (nextIndex >= ids.length) {
      const endedAt = roomClockTime(clock)
      setRoomClock({ roomId, index: current, trackId: ids[current] || null, time: endedAt, isPlaying: false })
      if (Boolean(activeRoomRef.current)) {
        setIsPlaying(false)
        updatePlaybackProgress(endedAt)
      }
      if (broadcast) announce({ index: current, time: endedAt, isPlaying: false })
      return false
    }
    const nextId = ids[nextIndex]
    setRoomClock({ roomId, index: nextIndex, trackId: nextId, time: 0, isPlaying: true })
    setCurrentByRoom((previous) => ({ ...previous, [roomId]: nextIndex }))
    if (Boolean(activeRoomRef.current) && !sleepPausedRef.current) {
      const candidate = libraryRef.current[nextId] || SEED_BY_ID[nextId]
      if (candidate) {
        const ready = getPreloadedTrack(candidate.id)
        if (ready?.streamUrl && audioRef.current) {
          audioRef.current.src = ready.streamUrl
          audioRef.current.play()?.catch(() => setIsPlaying(false))
          beginPlayback(roomId, roomQueueRef.current, nextIndex, ready)
        } else ensurePlayable(candidate).then((playable) => {
          if (!playable || sleepPausedRef.current || activeRoomRef.current !== roomId || roomClockRef.current.index !== nextIndex) return
          beginPlayback(roomId, roomQueueRef.current, nextIndex, playable)
        })
      }
    }
    if (broadcast) announce({ index: nextIndex, time: 0, isPlaying: true })
    return true
  }

  function roomSnapshot(overrides = {}) {
    const roomId = activeRoomRef.current
    if (!roomId) return null
    if (Boolean(activeRoomRef.current)) {
      const clockOverrides = {}
      if (Object.prototype.hasOwnProperty.call(overrides, 'isPlaying')) clockOverrides.isPlaying = overrides.isPlaying
      if (Object.prototype.hasOwnProperty.call(overrides, 'time')) clockOverrides.time = overrides.time
      if (Object.prototype.hasOwnProperty.call(overrides, 'index')) clockOverrides.index = overrides.index
      syncRoomClockFromPlayback(clockOverrides)
    }
    const clock = roomClockRef.current
    const index = Math.max(0, Math.min(Number(clock.index) || 0, Math.max(0, roomQueueRef.current.length - 1)))
    const stamp = overrides.heartbeat || overrides.snapshot ? { stateVersion: clock.stateVersion || 0, lastActorId: clock.lastActorId || '' } : nextCommand(roomId)
    const snapshot = {
      ...stamp,
      command: overrides.command || (Object.hasOwn(overrides, 'isPlaying') ? overrides.isPlaying ? 'PLAY' : 'PAUSE' : Object.hasOwn(overrides, 'index') ? 'CHANGE_TRACK' : Object.hasOwn(overrides, 'time') ? 'SEEK' : 'STATE'),
      type: 'state',
      roomId,
      sender: tabIdRef.current,
      index,
      trackId: roomQueueRef.current[index] || null,
      isPlaying: Boolean(clock.isPlaying),
      time: roomClockTime(clock),
      ts: Date.now(),
      ...overrides,
    }
    writeStorage(ROOM_STATE_KEY, snapshot)
    return snapshot
  }

  function announce(overrides = {}) {
    const snapshot = roomSnapshot(overrides)
    if (snapshot?.heartbeat && (snapshot.lastActorId !== currentUserRef.current?.id || !snapshot.isPlaying)) return
    if (snapshot) channelRef.current?.postMessage(snapshot)
  }

  function applyRemoteState(data) {
    if (!data?.roomId || data.roomId !== activeRoomRef.current || !acceptCommand(data)) return
    const previousTrackId = roomClockRef.current.trackId
    const room = roomsRef.current.find((candidate) => candidate.id === data.roomId)
    const roomQueue = room?.trackIds || roomQueueRef.current
    let index = typeof data.index === 'number' ? data.index : currentIndexRef.current
    if (data.trackId) {
      const found = roomQueue.indexOf(data.trackId)
      if (found >= 0) index = found
    }
    if (roomQueue.length) index = Math.max(0, Math.min(index, roomQueue.length - 1))
    const nextPlaying = data.isPlaying === undefined
      ? Boolean(roomClockRef.current.isPlaying)
      : Boolean(data.isPlaying)
    // Stop the audio on receipt; do not wait for a catalog-sized React commit.
    if (!nextPlaying && Boolean(activeRoomRef.current)) { audioRef.current?.pause(); youtubeRef.current?.pauseVideo() }
    const baseTime = Math.max(0, Number(data.time) || 0)
    const stamp = Number(data.ts) || Date.now()
    setRoomClock({
      roomId: data.roomId,
      index,
      trackId: roomQueue[index] || data.trackId || null,
      time: baseTime,
      updatedAt: stamp,
      isPlaying: nextPlaying,
      stateVersion: commandStamp(data).version,
      lastActorId: commandStamp(data).actor,
    })
    if (index !== currentIndexRef.current) {
      setCurrentByRoom((previous) => ({ ...previous, [data.roomId]: index }))
    }
    // Room playback stays active while browsing Home, Library and profiles.
    if (sleepPausedRef.current) return
    const indexChanged = index !== currentIndexRef.current
    if (indexChanged) {
      updatePlaybackProgress(0)
      const candidate = libraryRef.current[roomQueue[index]] || SEED_BY_ID[roomQueue[index]]
      if (candidate && !candidate.streamUrl && candidate.status !== 'ready') {
        ensurePlayable(candidate)
      }
    }
    const target = roomClockTime()
    const drift = computeMemberDrift(getPlaybackTime(), target).seconds
    recordRoomDrift(drift)
    const lateJoin = !hasInteractedRef.current && nextPlaying
    if (lateJoin) {
      pendingSeekRef.current = target
      setSeekSignal((value) => value + 1)
      setJoinPill({ time: target, roomName: activeRoomRef.current })
      setIsPlaying(true)
      return
    }
    const correction = driftCorrection(getPlaybackTime(), target, { loaded: previousTrackId !== (roomQueue[index] || data.trackId), explicit: !data.heartbeat && (data.command === 'SEEK' || data.type === 'FORCE_RESYNC') })
    clearTimeout(nudgeTimerRef.current)
    if (audioRef.current) audioRef.current.playbackRate = 1
    // Paused audio cannot converge with a rate adjustment.
    if (correction.seek || (!nextPlaying && drift > 0.12) || (drift > 1 && youtubeRef.current?.active)) {
      pendingSeekRef.current = target
      setSeekSignal((value) => value + 1)
    } else if (nextPlaying && audioRef.current && !youtubeRef.current?.active) {
      audioRef.current.playbackRate = correction.rate
      if (correction.rate !== 1) nudgeTimerRef.current = setTimeout(() => { if (audioRef.current) audioRef.current.playbackRate = 1 }, 4500)
    }
    setIsPlaying(nextPlaying)
    setJoinPill(null)
  }

  useEffect(() => {
    if (!roomPlaybackActive) {
      resetRoomTelemetry()
      return undefined
    }
    const sample = () => {
      if (document.visibilityState === 'hidden') return
      recordRoomDrift(computeMemberDrift(getPlaybackTime(), roomClockTime()).seconds)
    }
    sample()
    const timer = setInterval(sample, 1500)
    let lastRequest = 0
    const reconnect = (event) => {
      if (activeRoomRef.current !== activeRoomId || sleepPausedRef.current) return
      sample()
      // A page restore may have fired while disconnected. Never suppress the
      // first network recovery request, especially when a paused host is silent.
      if (navigator.onLine === false) return
      if (event?.type !== 'online' && Date.now() - lastRequest < 1000) return
      lastRequest = Date.now()
      requestRoomSync(activeRoomId, { reconnect: true })
    }
    const onVisibility = () => {
      if (document.visibilityState === 'visible') reconnect()
    }
    window.addEventListener('online', reconnect)
    window.addEventListener('pageshow', reconnect)
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      clearInterval(timer)
      window.removeEventListener('online', reconnect)
      window.removeEventListener('pageshow', reconnect)
      document.removeEventListener('visibilitychange', onVisibility)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [roomPlaybackActive, activeRoomId])

  useEffect(() => {
    const channel = createRealtimeTransport({onError: error=>console.warn('[EchoSync] realtime sync warning:',error?.message||error),getContext:()=>({library:libraryRef.current})})
    channelRef.current = channel

    channel.onmessage = (event) => {
      const data = event.data
      if (!data || data.sender === tabIdRef.current) return
      if (handleCloudEvent?.(data)) return
      if (handleSocialEvent?.(data)) return

      if ((data.type === 'invite' || data.type === 'room-invite') && data.invite) {
        setInvites((previous) => (
          previous.some((invite) => invite.id === data.invite.id)
            ? previous
            : [...previous, data.invite]
        ))
        if (data.invite.toUserId === currentUserRef.current?.id) {
          showToast({title:'Room invitation',subtitle:`@${data.invite.fromHandle || 'a listener'} invited you to ${data.invite.roomName}`,category:'room',action:{label:'Join',onClick:()=>acceptRoomInvite(data.invite.id)}})
        }
        return
      }

      if (data.type === 'lounge-message' && data.message) {
        const normalized = normalizeLoungeMessage(data.message)
        if (!normalized || !isFreshLoungeMessage(normalized)) return
        const isFreshMessage = !receivedLoungeIdsRef.current.has(normalized.id)
        if (isFreshMessage) {
          rememberBoundedId(receivedLoungeIdsRef.current, normalized.id)
          rememberLoungeUnread(normalized)
        }
        upsertLoungeMessage(normalized)
        setLoungeTyping((previous) => {
          if (!previous[normalized.author]) return previous
          const next = { ...previous }
          delete next[normalized.author]
          return next
        })
        return
      }

      if (data.type === 'lounge-reaction' && data.messageId) {
        applyLoungeReaction(data)
        return
      }

      if (data.type === 'lounge-delete' && data.messageId) {
        removeLoungeMessage(data.messageId)
        return
      }

      if (data.type === 'lounge-typing' && data.userId) {
        if (data.userId === currentUserRef.current?.id) return
        setLoungeTyping((previous) => ({ ...previous, [data.userId]: data.userId }))
        clearTimeout(loungeTypingClearRef.current[data.userId])
        loungeTypingClearRef.current[data.userId] = setTimeout(() => {
          setLoungeTyping((previous) => {
            if (!previous[data.userId]) return previous
            const next = { ...previous }
            delete next[data.userId]
            return next
          })
          delete loungeTypingClearRef.current[data.userId]
        }, LOUNGE_TYPING_MS)
        return
      }

      if (data.type === 'invite-resolved' && data.inviteId) {
        setInvites((previous) => previous.filter((invite) => invite.id !== data.inviteId))
        return
      }

      if (data.type === 'room-added' && data.room) {
        const incoming = normalizeRoom(data.room)
        if (!incoming) return
        setRooms((previous) => (
          previous.some((room) => room.id === incoming.id) ? previous : [...previous, incoming]
        ))
        return
      }

      if ((data.type === 'room-updated' || data.type === 'ROLE_UPDATE') && data.room) {
        if (!acceptCommand(data)) return
        const incoming = normalizeRoom(data.room)
        if (!incoming) return
        const previousRoom = roomsRef.current.find(room => room.id === incoming.id)
        const me = currentUserRef.current?.id
        if (previousRoom && incoming.id === activeRoomRef.current) {
          if (previousRoom.roles?.[me] !== incoming.roles?.[me]) showToast({ title:'Room role changed', subtitle:'You are now ' + (incoming.roles?.[me] || 'a listener'), category:'room' })
          const joined = incoming.members.filter(id => !previousRoom.members.includes(id))
          const left = previousRoom.members.filter(id => !incoming.members.includes(id))
          for (const id of joined) showToast({title:'Member joined', subtitle:(memberIndexRef.current[id]?.name || 'A listener') + ' joined the room', category:'room'})
          for (const id of left) showToast({title:'Member left', subtitle:(memberIndexRef.current[id]?.name || 'A listener') + ' left the room', category:'room'})
        }
        if (incoming.id === activeRoomRef.current) {
          const clock = roomClockRef.current
          const currentTrackId = clock.trackId || roomQueueRef.current[clock.index] || null
          const found = currentTrackId ? incoming.trackIds.indexOf(currentTrackId) : -1
          const nextIndex = incoming.trackIds.length
            ? Math.max(0, Math.min(found >= 0 ? found : clock.index, incoming.trackIds.length - 1))
            : 0
          roomQueueRef.current = incoming.trackIds
          setRoomClock({
            stateVersion: commandStamp(data).version,
            lastActorId: commandStamp(data).actor,
            roomId: incoming.id,
            index: nextIndex,
            trackId: incoming.trackIds[nextIndex] || null,
            time: found >= 0 ? roomClockTime(clock) : 0,
            isPlaying: Boolean(clock.isPlaying && incoming.trackIds.length),
          })
          setCurrentByRoom((previous) => ({ ...previous, [incoming.id]: nextIndex }))
          if (Boolean(activeRoomRef.current)) {
            updatePlaybackProgress(found >= 0 ? roomClockTime(clock) : 0)
            if (!incoming.trackIds.length) {
              setIsPlaying(false)
              audioRef.current?.pause()
            }
          }
        }
        roomsRef.current = roomsRef.current.map(room => room.id === incoming.id ? incoming : room)
        if (incoming.id === activeRoomRef.current) {
          const role = incoming.roles?.[currentUserRef.current?.id]
          roomControlRef.current = role === 'admin' || role === 'dj'
          canControlRef.current = roomControlRef.current
        }
        setRooms((previous) => previous.map((room) => (room.id === incoming.id ? incoming : room)))
        return
      }

      if (data.type === 'room-deleted' && data.roomId) {
        setRooms((previous) => previous.filter((room) => room.id !== data.roomId))
        setInvites((previous) => previous.filter((invite) => invite.roomId !== data.roomId))
        setMessages((previous) => {
          const next = { ...previous }
          delete next[data.roomId]
          return next
        })
        setUnreadRoomCounts((previous) => {
          const next = { ...previous }
          delete next[data.roomId]
          return next
        })
        clearRoomPreview(data.roomId)
        if (activeRoomRef.current === data.roomId) {
          const snapshot = soloSnapshotRef.current
          soloResumeRef.current = snapshot?.track
            ? { track: snapshot.track, time: snapshot.currentTime || 0, queue: snapshot.queue || [], index: snapshot.index || 0 }
            : null
          activeRoomRef.current = null
          setActiveRoomId(null)
          setView('home')
          viewRef.current = 'home'
          setIsPlaying(false)
          audioRef.current?.pause()
          updatePlaybackProgress(0)
          setDuration(0)
          showToast('That room was closed by its host.', 'lock')
        }
        return
      }

      if (data.type === 'member-changed' && data.roomId && (data.joinedId || data.leftId)) {
        const joining = Boolean(data.joinedId)
        const id = data.joinedId || data.leftId
        const updateMember = room => {
          if (room.id !== data.roomId || room.cloud || room.members.includes(id) === joining) return room
          if (!joining && room.roles?.[id] !== 'listener') return room
          return {
            ...room,
            members: joining ? [...room.members, id] : room.members.filter(member => member !== id),
            roles: { ...room.roles, [id]: room.roles?.[id] || 'listener' },
          }
        }
        const room = roomsRef.current.find(item => item.id === data.roomId)
        if (!room || updateMember(room) === room) return
        roomsRef.current = roomsRef.current.map(updateMember)
        setRooms(previous => previous.map(updateMember))
        if (activeRoomRef.current === room.id) showToast({
          title: joining ? 'Member joined' : 'Member left',
          subtitle: (memberIndexRef.current[id]?.name || 'A listener') + (joining ? ' joined the room' : ' left the room'),
          category: 'room',
        })
        return
      }
      if (data.type === 'member-changed' && data.roomId) {
        setRooms((previous) => previous.map((room) => (
          room.id === data.roomId
            ? normalizeRoom({ ...room, members: data.members, roles: data.roles || room.roles })
            : room
        )))
        return
      }

      if (['role-request','ROLE_REQUEST'].includes(data.type) && data.request && data.roomId) {
        const sourceRoom = roomsRef.current.find(room => room.id === data.roomId)
        const { id, userId, requested } = data.request
        if (!id || requested !== 'dj' || !sourceRoom?.members.includes(userId) ||
            (sourceRoom.roles?.[userId] || 'listener') !== 'listener' ||
            sourceRoom.requests?.some(item => item.id === id || item.userId === userId)) return
        notifyRoleRequest?.(data.roomId, data.request)
        setRooms((previous) => previous.map((room) => {
          if (room.id !== data.roomId) return room
          if ((room.requests || []).some((request) => request.id === id || request.userId === userId)) return room
          return { ...room, requests: [...(room.requests || []), data.request] }
        }))
        return
      }

      if (data.type === 'role-resolved' && data.roomId) {
        setRooms((previous) => previous.map((room) => {
          if (room.id !== data.roomId) return room
          const requests = data.requestId
            ? (room.requests || []).filter((request) => request.id !== data.requestId)
            : room.requests || []
          const roles = data.roles
            ? data.roles
            : data.approved && data.userId && data.role
              ? { ...(room.roles || {}), [data.userId]: data.role }
              : room.roles
          return { ...room, requests, roles }
        }))
        if (data.userId === currentUserRef.current?.id) {
          showToast(
            data.approved
              ? `You are now ${ROLE_COPY[data.role]?.label || 'a member'} in this room`
              : 'Your role request was declined',
            data.approved ? 'info' : 'lock',
          )
        }
        return
      }

      if (data.type === 'chat' && data.roomId && data.message) {
        const messageId = data.message.id
        const receipt = JSON.stringify([data.roomId, messageId])
        const isFreshMessage = !receivedChatIdsRef.current.has(receipt)
        if (isFreshMessage) {
          rememberBoundedId(receivedChatIdsRef.current, receipt)
          rememberRoomUnread(data.roomId, data.message)
        }
        setMessages((previous) => {
          const list = previous[data.roomId] || []
          if (list.some((message) => message.id === messageId)) return previous
          return { ...previous, [data.roomId]: [...list, data.message] }
        })
        return
      }

      if (data.type === 'chat-updated' && data.roomId && data.message) {
        data.message.reactions=(data.message.reactions||[]).map(reaction=>({...reaction,mine:reaction.userIds?.includes(currentUserRef.current?.id)||false}))
        setMessages((previous) => ({
          ...previous,
          [data.roomId]: (previous[data.roomId] || []).map((message) => (
            message.id === data.message.id ? data.message : message
          )),
        }))
        return
      }

      if (data.type === 'chat-delete' && data.roomId && data.messageId) {
        setMessages((previous) => ({
          ...previous,
          [data.roomId]: (previous[data.roomId] || []).filter((message) => message.id !== data.messageId),
        }))
        return
      }

      if (data.type === 'voice-live-start' && data.roomId && data.userId) {
        return
      }

      if (data.type === 'voice-chunk' && data.roomId && data.userId) {
        if(data.speaking !== false) markRemoteVoice(data.roomId, data.userId, data.mimeType)
        pushRemoteAudioChunk(data)
        return
      }

      if (data.type === 'voice-live-stop' && data.roomId && data.userId) {
        clearTimeout(remoteVoiceTimersRef.current[data.userId])
        delete remoteVoiceTimersRef.current[data.userId]
        setRemoteVoice((previous) => {
          const next = { ...previous }
          delete next[data.userId]
          return next
        })
        stopRemoteAudio(data.roomId, data.userId)
        return
      }

      if (data.type === 'typing' && data.roomId) {
        if (data.roomId !== activeRoomRef.current) return
        if (data.typing) {
          clearTimeout(typingClearRef.current)
          setTyping((previous) => ({ ...previous, [data.roomId]: data.userId }))
          typingClearRef.current = setTimeout(() => {
            setTyping((previous) => {
              if (previous[data.roomId] !== data.userId) return previous
              const next = { ...previous }
              delete next[data.roomId]
              return next
            })
          }, 2400)
        } else {
          setTyping((previous) => {
            if (previous[data.roomId] !== data.userId) return previous
            const next = { ...previous }
            delete next[data.roomId]
            return next
          })
        }
        return
      }

      if (data.type === 'join-sync-request' && data.roomId) {
        if (data.roomId === activeRoomRef.current && roomClockRef.current.lastActorId === currentUserRef.current?.id) {
          channel.postMessage(roomSnapshot({ heartbeat: true, snapshot: true }))
        }
        return
      }

      if (data.type === 'state') applyRemoteState(data)
    }

    return () => {
      channel.close()
      channelRef.current = null
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(()=>{const room=roomsRef.current.find(r=>r.id===activeRoomId);channelRef.current?.setContext?.({roomId:activeRoomId,roomCode:room?.code,userId:currentUserId,sharing:showActivity})},[activeRoomId,currentUserId,showActivity])

  useEffect(() => {
    const timer = setInterval(() => {
      const roomId = activeRoomRef.current
      if (!roomId) return
      // Passive controllers never replace the authoritative clock with local audio.
      const clock = roomClockRef.current
      if (!clock.isPlaying) return
      if (roomControlRef.current && clock.lastActorId === currentUserRef.current?.id && Date.now() - lastHeartbeatRef.current >= 5000) {
        lastHeartbeatRef.current = Date.now()
        announce({ heartbeat: true })
      }
    }, 1000)
    return () => clearInterval(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  return {
    broadcastRoom,
    requestRoomSync,
    scheduleRoomSync,
    setRoomClock,
    roomClockTime,
    roomTrackDuration,
    syncRoomClockFromPlayback,
    suspendRoomPlayback,
    resumeRoomOnEntry,
    advanceRoomClock,
    roomSnapshot,
    announce,
    applyRemoteState,
  }
}
