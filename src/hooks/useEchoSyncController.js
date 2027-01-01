import { listeningPreferences } from '../core/listeningPreferences.js'
import { listenForChatAudio, alertChat, isMuted } from '../lib/chatSound.js'
import { readQueueSession, saveQueueSession } from '../platform/web/queueSession.js'
import { createRemoteVoice } from '../services/remoteVoice.js'
import { useDynamicTasteCatalog } from './useDynamicTasteCatalog.js'
import { useNotifications } from './useNotifications.js'
import { isFreshLoungeMessage } from '../core/loungeExpiry.js'
import { roomFromCloud, cloudFingerprint, messageFromCloud } from '../cloud/cloudAdapter.js'
import { normalizeTasteProfile, rankListenerTracks } from '../core/listenerProfile.js'
import { useCloudBackend } from './useCloudBackend.js'
import { isSupabaseConfigured, getSupabaseClient } from '../lib/supabaseClient.js'
import { useSocialFeatures } from './useSocialFeatures.js'
import { useOverlayHistory } from './useOverlayHistory.js'
import { useStableActions } from './useStableActions.js'
import { useEffect, useMemo, useCallback, useRef, useState } from 'react'
import {
  consumeStorageFailure,
  accountDisplay,
  SOLO_ROOM_ID,
  SEED_BY_ID,
  ROOM_EMPTY_TRACK,
  EMPTY_TRACK,
  publicAccount,
  writeStorage,
  PUBLIC_LOUNGE_KEY,
  trimBoundedSet,
  USERS_KEY,
  ROOMS_KEY,
  MESSAGES_KEY,
  INVITES_KEY,
  writeUserValue,
  LIKES_KEY,
  sanitizeTrack,
  PLAYLISTS_KEY,
  RECENT_KEY,
  SETTINGS_KEY,
  TASTE_PROFILE_KEY,
  buildDailyStarterFeed,
  loadDailyFeedCache,
  fillDailyFeed,
  tasteSummary,
  buildDailyFeed,
  saveDailyFeedCache,
  TRANSLATE_KEY,
  clearActiveSession,
  readLegacyUserId,
  normalizeRoomCode,
  rememberBoundedId,
  readUserValue,
  DEFAULT_SETTINGS,
  saveLibraryEntry,
  likedIdsFrom,
  mergeLikedTracks,
  loadTasteProfile,
  writeActiveSession,
  slugifyHandle,
  handleFromEmail,
  displayNameFromHandle,
  randomAvatarPreset,
  LOCK_MESSAGE,
  safeText,
  uid,
  clockNow,
  ROOM_GRADIENTS,
  roomCode,
  normalizeLoungeMessage,
  LOUNGE_MESSAGE_LIMIT,
  likedTrackId,
  fetchLyrics,
  CURATED_TRANSLATIONS,
  translateLines,
  STREAM_CACHE_KEY,
  LIBRARY_CACHE_KEY,
  LYRIC_CACHE_KEY,
  TRANSLATION_CACHE_KEY,
  readStorage,
  formatBytes,
  clearPlaybackCaches,
  persistTrackArtwork,
  replaceTrackArtwork,
  fetchArtworkFallback,
  fetchJioSearch,
  fetchYtRadio, fetchYtCharts,
  resolveVideoId,
} from '../lib/appServices.js'
import { useAppState } from './useAppState.js'
import { startNetworkMonitor, setPreferredStreamQuality } from '../services/networkMonitor'
import { topTasteLabels, applyTasteSignal, buildTasteSuggestions } from '../core/listenerProfile.js'
import { playbackProgressStore } from '../state/playbackStore'
import { initials, normalizeArtworkUrl } from '../lib/media'
import { clearPreloadSession } from '../services/preloadManager'
import { compareCommands } from '../core/roomCommandPolicy.js'
import { ROLE_COPY } from '../components/shared/roomRoles'
import { usePlaybackEngine } from './usePlaybackEngine.js'
import { useRoomSync } from './useRoomSync.js'
import { rankBySearchSimilarity, searchSimilarity } from '../core/searchRanking.js'
import { playbackPalette } from './useTrackPalette.js'
import { artistPath, artistSlug, normalizeHandle, parseRoute, ROUTE_KEY, slugToArtistName, userPath } from '../lib/router.js'

// Connects session, library and community actions to the playback/sync hooks.
export function useEchoSyncController() {

  useEffect(() => {
    const notify = () => {
      if (!consumeStorageFailure()) return
      showToast("Changes weren't saved (storage full)", 'lock')
    }
    window.addEventListener('echosync-storage-failure', notify)
    notify()
    return () => window.removeEventListener('echosync-storage-failure', notify)
  }, [])

  const { queueFilter, setQueueFilter, sleepPausedRef,
    accounts,
    setAccounts,
    currentUserId,
    setCurrentUserId,
    view,
    setView,
    artistProfile,
    setArtistProfile,
    userProfile,
    setUserProfile,
    rooms,
    setRooms,
    activeRoomId,
    setActiveRoomId,
    soloQueue,
    setSoloQueue,
    soloPlayOrder,
    setSoloPlayOrder,
    currentByRoom,
    setCurrentByRoom,
    tasteProfile,
    setTasteProfile,
    isPlaying,
    setIsPlaying,
    duration,
    setDuration,
    volume,
    setVolume,
    muted,
    setMuted,
    library,
    setLibrary,
    liked,
    setLiked,
    playlists,
    setPlaylists,
    recent,
    setRecent,
    settings,
    setSettings,
    translateOn,
    setTranslateOn,
    translating,
    setTranslating,
    dailyFeed,
    setDailyFeed,
    dailyStatus,
    setDailyStatus,
    dailyRefresh,
    setDailyRefresh,
    crossfadeGain,
    setCrossfadeGain,
    sidebarOpen,
    setSidebarOpen,
    messages,
    setMessages,
    invites,
    setInvites,
    typing,
    setTyping,
    draft,
    setDraft,
    replyTo,
    setReplyTo,
    activeTab,
    setActiveTab,
    chatOpen,
    setChatOpen,
    unreadRoomCounts,
    setUnreadRoomCounts,
    latestRoomPreview,
    setLatestRoomPreview,
    loungeMessages,
    setLoungeMessages,
    loungeOpen,
    setLoungeOpen,
    loungeUnreadCount,
    setLoungeUnreadCount,
    latestLoungePreview,
    setLatestLoungePreview,
    loungeDraft,
    setLoungeDraft,
    loungeReplyTo,
    setLoungeReplyTo,
    loungeTyping,
    setLoungeTyping,
    loungeVoicePlaying,
    setLoungeVoicePlaying,
    loungeInvitingId,
    setLoungeInvitingId,
    searchOpen,
    setSearchOpen,
    searchContext,
    setSearchContext,
    pendingPlayId,
    setPendingPlayId,
    fullPlayer,
    setFullPlayer,
    queueOpen,
    setQueueOpen,
    settingsOpen,
    setSettingsOpen,
    membersOpen,
    setMembersOpen,
    joinRoomOpen,
    setJoinRoomOpen,
    roomEditor,
    setRoomEditor,
    playlistDialog,
    setPlaylistDialog,
    pendingPlaylistTrack,
    setPendingPlaylistTrack,
    addTrack,
    setAddTrack,
    activePlaylistId,
    setActivePlaylistId,
    toast,
    setToast,
    lyrics,
    setLyrics,
    lyricsRefresh,
    setLyricsRefresh,
    seekSignal,
    setSeekSignal,
    recoverySignal,
    setRecoverySignal,
    joinPill,
    setJoinPill,
    leavePrompt,
    setLeavePrompt,
    micOn,
    micMuted, setMicMuted,
    setMicOn,
    micLevel,
    setMicLevel,
    speaking,
    setSpeaking,
    duckTest,
    buffering,
    setBuffering,
    streamRecovering,
    setStreamRecovering,
    authOpen,
    setAuthOpen,
    authMode,
    setAuthMode,
    authReason,
    setAuthReason,
    authNotice,
    setAuthNotice,
    passcodeRoomId,
    setPasscodeRoomId,
    voiceNotePlaying,
    setVoiceNotePlaying,
    remoteVoice,
    setRemoteVoice,
    cacheRevision,
    setCacheRevision,
    pendingRoomCode,
    setPendingRoomCode,
    audioRef, youtubeRef, youtubeHostRef,
    loadedUrlRef,
    pendingSeekRef,
    progressRef,
    lastPauseAtRef,
    playAttemptIdRef,
    resumeAttemptRef,
    advanceCheckRef,
    channelRef,
    accountsJsonRef,
    tabIdRef,
    activeRoomRef,
    roomsRef,
    queueIdsRef,
    roomQueueRef,
    currentIndexRef,
    isPlayingRef,
    canControlRef,
    roomControlRef,
    roomClockRef,
    libraryRef,
    currentUserRef,
    memberIndexRef,
    messagesRef,
    settingsRef,
    invitesRef,
    toastTimerRef,
    typingTimerRef,
    typingBroadcastRef,
    typingClearRef,
    micRef,
    duckRef,
    handleEndedRef,
    hasInteractedRef,
    pendingAuthActionRef,
    stallTimerRef,
    recoveryRef,
    remoteVoiceTimersRef,
    remoteAudioQueueRef,
    acceptedInviteRoomsRef,
    roomPreviewTimersRef,
    receivedChatIdsRef,
    receivedLoungeIdsRef,
    loungeMessagesRef,
    loungeOpenRef,
    loungeUnreadRef,
    loungePreviewTimerRef,
    loungeTypingClearRef,
    lastLoungeTypingRef,
    loungeInviteGuardRef,
    viewRef,
    chatOpenRef,
    soloSnapshotRef,
    soloResumeRef,
    soloQueueRef,
    soloPlayOrderRef,
    shuffleSeedRef,
    previousShuffleRef,
    searchRoomRef,
    searchTargetRef,
    playRequestRef,
  } = useAppState()
  const [sharedPlaylistId,setSharedPlaylistId]=useState(()=>parseRoute(typeof window==='undefined'?'/':window.location.pathname,typeof window==='undefined'?'':window.location.search).playlistId || null)
  const lastRoutePathRef = useRef(
    typeof window === 'undefined' ? '/' : `${window.location.pathname}${window.location.search}`,
  )
  useEffect(listenForChatAudio, [])
  useEffect(()=>{
    function openNotification({data}) {
      if(data?.type!=='echo-open-chat')return
      if(!data.roomId)openLounge()
      else if(activeRoomRef.current===data.roomId)openRoomChat()
      else navigateView('rooms')
    }
    navigator.serviceWorker?.addEventListener('message',openNotification)
    return ()=>navigator.serviceWorker?.removeEventListener('message',openNotification)
  },[currentUserId,activeRoomId])
  const { notifications, notify, markNotificationsRead, clearNotifications } = useNotifications(setToast)
  const roleRequestRef = useRef(resolveRoleRequest); roleRequestRef.current = resolveRoleRequest
  useEffect(()=>{clearNotifications()},[currentUserId,clearNotifications])
  const dynamicCatalogTracks = useDynamicTasteCatalog(tasteProfile, currentUserId || 'guest', fetchJioSearch, dailyRefresh > 0, fetchYtCharts).tracks

  const currentAccount = currentUserId ? accounts[currentUserId] : null

  const dailyDayKey = new Date().toISOString().slice(0, 10)

  const currentUser = useMemo(() => (
    currentAccount ? accountDisplay({ ...currentAccount, online: true }) : null
  ), [currentAccount])

  function currentLocationPath() {
    return typeof window === 'undefined' ? '/' : `${window.location.pathname}${window.location.search}`
  }

  function writeRoute(path, options = {}) {
    if (typeof window === 'undefined' || !path) return
    const previous = window.history.state && typeof window.history.state === 'object' ? window.history.state : {}
    const alreadyMarked = Boolean(previous[ROUTE_KEY])
    if (!options.replace && alreadyMarked && currentLocationPath() === path) return
    const previousIndex = Number(previous[ROUTE_KEY]?.index) || 0
    const nextState = {
      ...previous,
      [ROUTE_KEY]: { index: options.replace ? previousIndex : previousIndex + 1 },
    }
    // A URL change closes any open overlay; never let the overlay history
    // traverse Back after the route has already moved forward.
    delete nextState.__echoOverlay
    window.history[options.replace ? 'replaceState' : 'pushState'](nextState, '', path)
    lastRoutePathRef.current = path
  }

  const [catalogRoute,setCatalogRoute] = useState(()=>parseRoute(window.location.pathname,window.location.search))
  function applyRoute(route) {
    if (!route) return
    if(route.view==='watch'||route.view==='album'){setCatalogRoute(route);setView(route.view);viewRef.current=route.view;setSearchOpen(false);return}
    if(route.view==='playlist'){setSearchOpen(false);setSharedPlaylistId(route.playlistId);setView('playlist');viewRef.current='playlist';return}
    if (route.view === 'artist' || route.view === 'user') {
      setSearchOpen(false)
      setFullPlayer(false)
      setLoungeOpen(false)
      setChatOpen(false)
      setQueueOpen(false)
        if (route.view === 'artist') {
        setArtistProfile(route.artist || null)
        setUserProfile(null)
        setView('artist')
        viewRef.current = 'artist'
      } else {
        setUserProfile(route.user || null)
        setArtistProfile(null)
        setView('user')
        viewRef.current = 'user'
      }
      return
    }
    setArtistProfile(null)
    setUserProfile(null)
    if (route.view === 'room') {
      const compact = normalizeRoomCode(route.code)
      const room = roomsRef.current.find((item) => (
        normalizeRoomCode(item.code) === compact || item.id === route.code
      ))
      if (!room) {
        setView('rooms')
        viewRef.current = 'rooms'
        return
      }
      if (activeRoomRef.current === room.id) {
        setView('room')
        viewRef.current = 'room'
        setFullPlayer(false)
        resumeRoomOnEntry(room.id)
      } else {
        joinRoom(room, undefined, { fromRoute: true })
      }
      return
    }
    if (route.view === 'rooms' || route.view === 'library') {
      setView(route.view)
      viewRef.current = route.view
      return
    }
    setJoinPill(null)
    setActivePlaylistId(null)
    setView('home')
    viewRef.current = 'home'
  }

  // Restore the view named by the address bar, then follow browser Back/Forward.
  useEffect(() => {
    if (typeof window === 'undefined') return undefined
    const initial = parseRoute(window.location.pathname, window.location.search)
    const previous = window.history.state && typeof window.history.state === 'object' ? window.history.state : {}
    if (!previous[ROUTE_KEY]) {
      window.history.replaceState({ ...previous, [ROUTE_KEY]: { index: 0 } }, '', currentLocationPath())
    }
    if (initial.notFound) {
      window.history.replaceState({ ...(window.history.state || {}), [ROUTE_KEY]: { index: 0 } }, '', '/')
    }
    lastRoutePathRef.current = currentLocationPath()
    if (initial.view === 'room') {
      const compact = normalizeRoomCode(initial.code)
      const room = roomsRef.current.find((item) => (
        normalizeRoomCode(item.code) === compact || item.id === initial.code
      ))
      if (room) joinRoom(room, undefined, { fromRoute: true })
      else {
        setView('rooms')
        viewRef.current = 'rooms'
      }
    }
    const onPop = () => {
      const path = currentLocationPath()
      if (path === lastRoutePathRef.current) return
      lastRoutePathRef.current = path
      applyRoute(parseRoute(window.location.pathname, window.location.search))
    }
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const activeRoom = activeRoomId ? rooms.find((room) => room.id === activeRoomId) || null : null

  const inRoom = Boolean(activeRoom)

  const roomPlaybackActive = Boolean(activeRoom)

  const role = inRoom ? activeRoom.roles?.[currentUserId] || 'listener' : 'listener'

  const canControlRoom = role === 'admin' || role === 'dj'

  const canControl = !roomPlaybackActive || canControlRoom

  const canModerate = roomPlaybackActive && role === 'admin'

  const remoteSpeaking = Object.keys(remoteVoice).length > 0

  const voiceSpeaking = speaking || remoteSpeaking

  const repeatMode = roomPlaybackActive ? 'off' : ['off', 'all', 'one'].includes(settings.repeatMode) ? settings.repeatMode : 'off'

  const shuffleEnabled = !roomPlaybackActive && Boolean(settings.shuffleEnabled)

  const soloPlaybackIds = useMemo(() => shuffleEnabled && soloQueue.length
    ? [
        ...new Set([
          ...soloPlayOrder.filter((id) => soloQueue.includes(id)),
          ...soloQueue.filter((id) => !soloPlayOrder.includes(id)),
        ]),
      ]
    : soloQueue, [shuffleEnabled, soloQueue, soloPlayOrder])

  const activeKey = roomPlaybackActive ? activeRoom.id : SOLO_ROOM_ID

  const queueIds = roomPlaybackActive ? activeRoom.trackIds : soloPlaybackIds

  const queue = useMemo(() => queueIds.map((id) => {
    if (library[id]) return library[id]
    if (SEED_BY_ID[id]) return { ...SEED_BY_ID[id], status: 'pending', streamUrl: null }
    return {
      id,
      title: 'Loading track…',
      artist: 'EchoSync',
      album: '',
      duration: 0,
      status: 'pending',
      c1: '#26303a',
      c2: '#a65845',
    }
  }), [queueIds, library])

  const soloIndex = currentByRoom[SOLO_ROOM_ID] ?? 0
  useEffect(() => {
    saveQueueSession(currentUserId, soloQueue, soloPlayOrder, soloIndex, settings.shuffleEnabled)
  }, [currentUserId, soloQueue, soloPlayOrder, soloIndex, settings.shuffleEnabled])

  const requestedIndex = currentByRoom[activeKey] ?? 0

  const currentIndex = queue.length ? Math.min(requestedIndex, queue.length - 1) : 0

  const track = queue[currentIndex] || (roomPlaybackActive ? ROOM_EMPTY_TRACK : EMPTY_TRACK)

  const roomMessages = activeRoomId ? messages[activeRoomId] || [] : []

  const typingMemberId = activeRoomId ? typing[activeRoomId] || null : null

  const likedSet = Array.isArray(liked) ? liked : []

  const displayRoom = roomPlaybackActive && activeRoom ? activeRoom : {
    id: SOLO_ROOM_ID,
    name: 'Your listening session',
    accent: '#f16b73',
    accent2: '#f2b38e',
    members: [],
    roles: {},
    requests: [],
    trackIds: soloQueue,
    code: '',
  }

  const publicUsers = useMemo(() => {
    const next = {}
    Object.entries(accounts).forEach(([id, account]) => {
      next[id] = publicAccount(accountDisplay({ ...account, online: id === currentUserId || Boolean(account.cloud && account.online) }), id === currentUserId || Boolean(account.cloud && account.online))
    })
    return next
  }, [accounts, currentUserId])

  const memberIndex = useMemo(() => {
    const next = { ...publicUsers }
    if (currentUser) next[currentUser.id] = currentUser
    return next
  }, [publicUsers, currentUser])

  const pendingRequest = activeRoom?.requests?.find((request) => request.userId === currentUserId) || null

  const moderatorRequest = canModerate
    ? (activeRoom?.requests || []).find((request) => request.userId !== currentUserId) || null
    : null

  const pendingInvite = currentUser
    ? invites.find((invite) => invite.toUserId === currentUser.id) || null
    : null

  const shellChatOpen = inRoom && view === 'room' && chatOpen

  const shellQueueOpen = queueOpen

  const shellDrawerOpen = shellChatOpen || loungeOpen || shellQueueOpen

  const activeRoomUnread = activeRoomId ? unreadRoomCounts[activeRoomId] || 0 : 0

  const loungeTypingId = Object.values(loungeTyping)[0] || null

  const loungeTypingMember = loungeTypingId
    ? (memberIndex[loungeTypingId] || { id: loungeTypingId, name: 'Someone', handle: 'listener' })
    : null

  const lyricsKey = track?.id || 'empty'

  useEffect(() => {
    return startNetworkMonitor()
  }, [])

  useEffect(() => {
    setLeavePrompt(previous => previous?.roomId === activeRoomId ? previous : null)
    activeRoomRef.current = activeRoomId
  }, [activeRoomId])

  useEffect(() => {
    viewRef.current = view
  }, [view])

  const readingChat = chatOpen && activeTab === 'chat' && !queueOpen && !loungeOpen && !fullPlayer
  useEffect(() => {
    chatOpenRef.current = readingChat
  }, [readingChat])

  useEffect(() => {
    loungeOpenRef.current = loungeOpen
    if (!loungeOpen) {
      setLoungeVoicePlaying(false)
      return
    }
    setLoungeUnreadCount(0)
    loungeUnreadRef.current = 0
    setLatestLoungePreview(null)
    clearTimeout(loungePreviewTimerRef.current)
  }, [loungeOpen])

  useEffect(() => {
    loungeMessagesRef.current = loungeMessages
    writeStorage(PUBLIC_LOUNGE_KEY, loungeMessages)
  }, [loungeMessages])

  useEffect(() => {
    const onVisibilityChange = () => {
      if (document.visibilityState !== 'visible' || !loungeOpenRef.current) return
      setLoungeUnreadCount(0)
      loungeUnreadRef.current = 0
      setLatestLoungePreview(null)
      clearTimeout(loungePreviewTimerRef.current)
    }
    document.addEventListener('visibilitychange', onVisibilityChange)
    return () => document.removeEventListener('visibilitychange', onVisibilityChange)
  }, [])

  useEffect(() => {
    trimBoundedSet(receivedChatIdsRef.current)
    trimBoundedSet(receivedLoungeIdsRef.current)
    trimBoundedSet(acceptedInviteRoomsRef.current)
  }, [])

  useEffect(() => () => {
    clearTimeout(loungePreviewTimerRef.current)
    Object.values(loungeTypingClearRef.current).forEach((timer) => clearTimeout(timer))
  }, [])

  useEffect(() => {
    if (view !== 'room') setChatOpen(false)
    if (view === 'room') setQueueOpen(false)
  }, [view])

  useEffect(() => {
    if (searchOpen) setChatOpen(false)
  }, [searchOpen])

  useEffect(() => {
    if (fullPlayer) setQueueOpen(false)
  }, [fullPlayer])

  useEffect(() => {
    if (!activeRoomId || !readingChat) return
    const markVisibleChatRead = () => {
      if (document.hidden) return
      setUnreadRoomCounts((previous) => {
        if (!previous[activeRoomId]) return previous
        const next = { ...previous }
        delete next[activeRoomId]
        return next
      })
      clearRoomPreview(activeRoomId)
    }
    markVisibleChatRead()
    document.addEventListener('visibilitychange', markVisibleChatRead)
    return () => document.removeEventListener('visibilitychange', markVisibleChatRead)
  }, [activeRoomId, readingChat])

  useEffect(() => () => {
    Object.values(roomPreviewTimersRef.current).forEach((timer) => clearTimeout(timer))
  }, [])

  useEffect(() => {
    roomsRef.current = rooms
  }, [rooms])

  useEffect(() => {
    queueIdsRef.current = queueIds
  }, [queueIds])

  useEffect(() => {
    soloQueueRef.current = soloQueue
  }, [soloQueue])

  useEffect(() => {
    soloPlayOrderRef.current = soloPlaybackIds
  }, [soloPlaybackIds])

  useEffect(() => {
    if (!isPlaying) lastPauseAtRef.current = Date.now()
  }, [isPlaying])

  useEffect(() => {
    roomQueueRef.current = activeRoom?.trackIds || []
  }, [activeRoom])

  useEffect(() => {
    libraryRef.current = library
  }, [library])

  useEffect(() => {
    currentIndexRef.current = currentIndex
  }, [currentIndex])

  useEffect(() => {
    isPlayingRef.current = isPlaying
  }, [isPlaying])

  useEffect(() => {
    canControlRef.current = canControl
  }, [canControl])

  useEffect(() => {
    roomControlRef.current = canControlRoom
  }, [canControlRoom])

  useEffect(() => {
    currentUserRef.current = currentUser
  }, [currentUser])

  useEffect(() => {
    memberIndexRef.current = memberIndex
  }, [memberIndex])

  useEffect(() => {
    messagesRef.current = messages
  }, [messages])

  useEffect(() => {
    settingsRef.current = settings
  }, [settings])

  useEffect(() => {
    invitesRef.current = invites
  }, [invites])

  useEffect(() => {
    const raw = JSON.stringify(accounts)
    if (raw === accountsJsonRef.current) return
    accountsJsonRef.current = raw
    writeStorage(USERS_KEY, accounts)
  }, [accounts])

  useEffect(() => {
    function handleStorage(event) {
      if (event.key !== USERS_KEY || !event.newValue) return
      let incoming
      try {
        incoming = JSON.parse(event.newValue)
      } catch {
        return
      }
      if (!incoming || typeof incoming !== 'object') return
      accountsJsonRef.current = event.newValue
      setAccounts((previous) => {
        let changed = false
        const next = { ...previous }
        Object.entries(incoming).forEach(([id, account]) => {
          if (JSON.stringify(next[id]) !== JSON.stringify(account)) {
            next[id] = account
            changed = true
          }
        })
        return changed ? next : previous
      })
    }
    window.addEventListener('storage', handleStorage)
    return () => window.removeEventListener('storage', handleStorage)
  }, [])

  useEffect(() => {
    writeStorage(ROOMS_KEY, rooms)
  }, [rooms])

  useEffect(() => {
    writeStorage(MESSAGES_KEY, messages)
  }, [messages])

  useEffect(() => {
    writeStorage(INVITES_KEY, invites)
  }, [invites])

  useEffect(() => {
    writeUserValue(
      LIKES_KEY,
      currentUserId || 'guest',
      liked.map(id => library[id] ? sanitizeTrack(library[id]) : id),
    )
  }, [currentUserId, liked, library])

  useEffect(() => {
    if (!currentUserId) return
    writeUserValue(PLAYLISTS_KEY, currentUserId, playlists)
  }, [currentUserId, playlists])

  useEffect(() => {
    writeUserValue(RECENT_KEY, currentUserId || 'guest', recent)
  }, [currentUserId, recent])

  useEffect(() => {
    if (!currentUserId) return
    writeUserValue(SETTINGS_KEY, currentUserId, settings)
    setPreferredStreamQuality(settings.quality || 'auto')
  }, [currentUserId, settings])

  useEffect(() => {
    writeUserValue(TASTE_PROFILE_KEY, currentUserId || 'guest', tasteProfile)
  }, [currentUserId, tasteProfile])

  useEffect(() => {
    const userKey = currentUserId || 'guest'
    const starter = buildDailyStarterFeed(dailyDayKey, userKey, library)
    const existing = loadDailyFeedCache(dailyDayKey)
    const existingUser = existing?.users?.[userKey]
    if (existing) {
      setDailyFeed(fillDailyFeed(existing, starter, userKey))
      if (existingUser && dailyRefresh === 0) {
        setDailyStatus('ready')
        return undefined
      }
    }
    let cancelled = false
    setDailyStatus('loading')
    const taste = {
      ...tasteSummary(library, likedSet, recent, playlists),
      profileArtists: topTasteLabels(tasteProfile.artists, 4),
      profileLanguages: topTasteLabels(tasteProfile.languages, 2),
      profileVibes: topTasteLabels(tasteProfile.vibes, 3),
      profileSearches: tasteProfile.searches.slice(0, 2).map((entry) => entry.query),
      profileEvents: tasteProfile.events,
    }
    if (dailyRefresh === 0) {
      setDailyFeed(fillDailyFeed(existing, starter, userKey))
      setDailyStatus('ready')
      return undefined
    }
    buildDailyFeed({
      dayKey: dailyDayKey,
      userKey,
      taste,
      rotation: dailyRefresh,
      existing,
    })
      .then((feed) => {
        if (cancelled) return
        const users = { ...(existing?.users || {}), ...feed.users }
        const next = fillDailyFeed(
          { dayKey: dailyDayKey, builtAt: feed.builtAt, liveCount: feed.liveCount, trending: feed.trending, users },
          starter,
          userKey,
        )
        setDailyFeed(next)
        setDailyStatus('ready')
        saveDailyFeedCache(dailyDayKey, next)
      })
      .catch(() => {
        if (cancelled) return
        setDailyStatus((previous) => (previous === 'ready' ? 'ready' : 'error'))
      })
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dailyDayKey, currentUserId, dailyRefresh])

  useEffect(() => {
    if (!sidebarOpen) return undefined
    const onKey = (event) => {
      if (event.key === 'Escape') setSidebarOpen(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [sidebarOpen])

  useEffect(() => {
    const onResize = () => {
      if (window.innerWidth > 880) setSidebarOpen(false)
    }
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [])

  useEffect(() => {
    writeStorage(TRANSLATE_KEY, translateOn)
  }, [translateOn])

  useEffect(() => {
    if (!currentUser) return
    const handleInteraction = () => {
      hasInteractedRef.current = true
    }
    window.addEventListener('pointerdown', handleInteraction, { once: true })
    window.addEventListener('keydown', handleInteraction, { once: true })
    return () => {
      window.removeEventListener('pointerdown', handleInteraction)
      window.removeEventListener('keydown', handleInteraction)
    }
  }, [currentUser])

  useEffect(() => {
    const onResize = () => {
    }
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [])

  useEffect(() => {
    const onKeyDown = (event) => {
      if (((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') || (event.key === '/' && !event.ctrlKey && !event.metaKey && !/INPUT|TEXTAREA|SELECT/.test(event.target?.tagName) && !event.target?.isContentEditable)) {
        event.preventDefault()
        if (!fullPlayer && !document.querySelector('[aria-modal="true"]')) openSearchExperience()
      }
      if (event.key === 'Escape') {
        if (searchOpen) closeSearchExperience()
        else if (fullPlayer) setFullPlayer(false)
        else if (addTrack) setAddTrack(null)
        else if (playlistDialog) setPlaylistDialog(null)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [searchOpen, fullPlayer, addTrack, playlistDialog])

  useEffect(() => {
    if (!currentUserId) return
    if (accounts[currentUserId]) return
    clearActiveSession()
    setCurrentUserId(null)
  }, [accounts, currentUserId])

  useEffect(() => {
    if (!activeRoomId) return
    if (rooms.some((room) => room.id === activeRoomId)) return
    leaveRoomPlayback()
    setView('home')
    viewRef.current = 'home'
    writeRoute('/', { replace: true })
  }, [rooms, activeRoomId])


  useEffect(() => {
    if (activeRoomId) return
    const resume = soloResumeRef.current
    if (!resume?.track || track?.id !== resume.track) return
    soloResumeRef.current = null
    pendingSeekRef.current = resume.time || 0
    setSeekSignal((value) => value + 1)
    updatePlaybackProgress(resume.time || 0)
    setDuration(track?.duration || 0)
  }, [activeRoomId, track?.id, track?.streamUrl])

  useEffect(() => {
    if (!currentUser) return
    const action = pendingAuthActionRef.current
    if (!action) return
    pendingAuthActionRef.current = null
    executeAuthIntent(action)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentUser])

  useEffect(() => {
    if (currentUser || !pendingRoomCode) return
    setAuthMode('signin')
    setAuthReason(`Log in or sign up to join room ${normalizeRoomCode(pendingRoomCode)}.`)
    setAuthOpen(true)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    if (!currentUser || !pendingRoomCode) return
    const code = normalizeRoomCode(pendingRoomCode)
    const room = rooms.find((candidate) => normalizeRoomCode(candidate.code) === code)
    if (!room && isSupabaseConfigured()) {setPendingRoomCode('');joinRoomByCode(code).then(result=>{if(result?.error)showToast(result.error)});return}
    if (!room) {
      setJoinRoomOpen(true)
      return
    }
    if (room.private) rememberBoundedId(acceptedInviteRoomsRef.current, room.id)
    setPendingRoomCode('')
    joinRoom(room)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentUser, pendingRoomCode, rooms])

  useEffect(() => {
    if (!activeRoomId) return
    setDraft('')
    setReplyTo(null)
    setTyping({})
    setJoinPill(null)
  }, [activeRoomId])

  useEffect(() => () => {
    clearTimeout(toastTimerRef.current)
    clearTimeout(typingTimerRef.current)
    clearTimeout(typingBroadcastRef.current)
    clearTimeout(typingClearRef.current)
    clearInterval(duckRef.current.interval)
    clearTimeout(duckRef.current.timer)
    if (micRef.current.raf) cancelAnimationFrame(micRef.current.raf)
    if (micRef.current.recorder && micRef.current.recorder.state !== 'inactive') {
      try { micRef.current.recorder.stop() } catch { /* already stopped */ }
    }
    micRef.current.stream?.getTracks().forEach((streamTrack) => streamTrack.stop())
    if (micRef.current.ctx) micRef.current.ctx.close()
    cleanupAllRemoteVoice()
    audioRef.current?.pause()
  }, [])

  function hydrateUser(id, remote) {
    const userLikes = readUserValue(LIKES_KEY, id, [])
    const userPlaylists = readUserValue(PLAYLISTS_KEY, id, [])
    const userRecent = readUserValue(RECENT_KEY, id, [])
    const userSettings = { ...DEFAULT_SETTINGS, ...(readUserValue(SETTINGS_KEY, id, {}) || {}), ...listeningPreferences(remote) }
    ;(Array.isArray(userLikes) ? userLikes : []).forEach((entry) => {
      if (!entry?.title) return
      const track = sanitizeTrack(entry)
      if (track.id) saveLibraryEntry(track.id, track)
    })
    setLiked(likedIdsFrom(userLikes))
    setLibrary((previous) => mergeLikedTracks(previous, userLikes).library)
    setPlaylists(Array.isArray(userPlaylists) ? userPlaylists : [])
    setRecent(Array.isArray(userRecent) ? userRecent : [])
    setTasteProfile({...loadTasteProfile(id),sessionMomentum:[]})
    setSettings(userSettings)
    setTranslateOn(Boolean(userSettings.autoTranslate))
    setPreferredStreamQuality(userSettings.quality || 'auto')
    if (userSettings.defaultVolume !== undefined) {
      const level = Math.max(0, Math.min(1, Number(userSettings.defaultVolume)))
      setVolume(level)
      setMuted(level === 0)
    }
    setActiveRoomId(null)
    const route = parseRoute(window.location.pathname, window.location.search)
    const keepPlayback = (!currentUserId || route.view === 'watch') && soloQueueRef.current.length > 0
    if (['watch','album','artist','user','playlist'].includes(route.view)) {
      applyRoute(route)
    } else if (route.view !== 'room') {
      setActivePlaylistId(null)
      setView('home')
      viewRef.current = 'home'
      setArtistProfile(null)
      setUserProfile(null)
      writeRoute('/', { replace: true })
    }
    if (!keepPlayback) {
      const saved = readQueueSession(id, libraryRef.current, userSettings.shuffleEnabled)
      setSoloQueue(saved.ids)
      setSoloPlayOrder(saved.order)
      soloQueueRef.current = saved.ids
      soloPlayOrderRef.current = saved.order
      setCurrentByRoom({ [SOLO_ROOM_ID]: saved.index })
      setIsPlaying(false)
      playbackProgressStore.set(0)
      progressRef.current = 0
      updatePlaybackProgress(0)
      setDuration(0)
    }
    setDraft('')
    setReplyTo(null)
    setJoinPill(null)
    setSearchOpen(false)
    if (!keepPlayback) setFullPlayer(false)
    setSettingsOpen(false)
    setMembersOpen(false)
    setJoinRoomOpen(false)
    setRoomEditor(null)
    if (!keepPlayback) {
      soloSnapshotRef.current = { track: null, currentTime: 0, isPlaying: false, queue: [], index: 0 }
      soloResumeRef.current = null
    }
    searchRoomRef.current = null
    setPlaylistDialog(null)
    setAddTrack(null)
    setPendingPlaylistTrack(null)
  }

  function finishAuth(id, remember, remote) {
    writeActiveSession(id, remember)
    hydrateUser(id, remote)
    setCurrentUserId(id)
    setAuthOpen(false)
    setAuthReason('')
    setAuthNotice('')
  }

  function signIn({ identifier, email, password, remember }) {
    if(cloud.configured)return cloud.auth('signin',{identifier:identifier||email,password,remember})
    const typed = String(identifier ?? email ?? '').trim().toLowerCase().replace(/^@/, '')
    const cleanHandle = slugifyHandle(typed)
    if (!typed || !password) return { error: 'Enter your email or username and password.' }
    const account = Object.values(accounts).find((candidate) => (
      candidate.email?.toLowerCase() === typed || candidate.handle?.toLowerCase() === cleanHandle
    ))
    if (!account) return { error: 'No account found. Check your email or username, or create one.' }
    if (account.password !== password) return { error: 'That password does not match.' }
    finishAuth(account.id, remember)
    setActivePlaylistId(null)
    showToast(`Welcome back, ${account.name.split(' ')[0]}`)
    return {}
  }

  function signUp({ email, username, handle, password, remember }) {
    if (!password || password.length < 6) return { error: 'Use at least 6 characters for your password.' }
    if(cloud.configured)return cloud.auth('signup',{email,username,handle,password,remember})
    const typed = String(email || '').trim().toLowerCase()
    const cleanHandle = slugifyHandle(username || handle || handleFromEmail(typed))
    if (!typed || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(typed)) return { error: 'Enter a valid email address.' }
    if (cleanHandle.length < 3) return { error: 'Choose a username with at least 3 characters.' }
    const taken = Object.values(accounts).some((candidate) => candidate.handle === cleanHandle)
    if (taken) return { error: 'That username is taken. Try another.' }
    if (Object.values(accounts).some((candidate) => candidate.email?.toLowerCase() === typed)) {
      return { error: 'That email is already registered. Log in instead.' }
    }
    let id = cleanHandle
    let suffix = 1
    while (accounts[id]) {
      suffix += 1
      id = `${cleanHandle}${suffix}`
    }
    const cleanName = displayNameFromHandle(cleanHandle)
    const chosen = randomAvatarPreset(id)
    const account = {
      id,
      name: cleanName,
      handle: cleanHandle,
      email: typed,
      password,
      initials: initials(cleanName),
      av1: chosen.av1,
      av2: chosen.av2,
      preset: chosen.id,
      showActivity: true,
      allowInvites: true,
      createdAt: Date.now(),
    }
    setAccounts((previous) => ({ ...previous, [id]: account }))
    finishAuth(id, remember)
    showToast(`Account created — welcome, ${cleanName.split(' ')[0]}`)
    return {}
  }

  function signOut() {
    if(cloud.configured)return cloud.signOut()
    localSignOut()
  }

  function localSignOut() {
    saveQueueSession(currentUserId, [])
    clearActiveSession()
    clearPreloadSession()
    setIsPlaying(false)
    audioRef.current?.pause()
    stopMic()
    setCurrentUserId(null)
    setLiked([])
    setPlaylists([])
    setRecent([])
    setSoloQueue([])
    setSoloPlayOrder([])
    soloQueueRef.current = []
    soloPlayOrderRef.current = []
    setCurrentByRoom({ [SOLO_ROOM_ID]: 0 })
    setTasteProfile({...loadTasteProfile('guest'),sessionMomentum:[]})
    setSettings({ ...DEFAULT_SETTINGS })
    setTranslateOn(false)
    setActiveRoomId(null)
    setActivePlaylistId(null)
    setView('home')
    viewRef.current = 'home'
    setArtistProfile(null)
    setUserProfile(null)
    writeRoute('/', { replace: true })
    setSearchOpen(false)
    searchRoomRef.current = null
    setFullPlayer(false)
    setSettingsOpen(false)
    setMembersOpen(false)
    setJoinRoomOpen(false)
    setRoomEditor(null)
    setPlaylistDialog(null)
    setAddTrack(null)
    setPendingRoomCode('')
    setPasscodeRoomId(null)
    setAuthOpen(false)
    setAuthReason('')
    setAuthNotice('')
    setDraft('')
    setReplyTo(null)
    showToast('Signed out — your account is waiting when you return.')
  }

  function saveProfile(patch) {
    if(cloud.configured)return cloud.saveProfile(patch)
    if (!currentUserId || !accounts[currentUserId]) return { error: 'Sign in to edit your profile.' }
    const account = accounts[currentUserId]
    const cleanHandle = slugifyHandle(patch.handle || account.handle)
    const typed = String(patch.email ?? account.email ?? '').trim().toLowerCase()
    const cleanName = safeText(patch.name) || displayNameFromHandle(cleanHandle)
    if (cleanHandle.length < 3) return { error: 'Choose a username with at least 3 characters.' }
    if (!typed || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(typed)) return { error: 'Enter a valid email address.' }
    if (Object.values(accounts).some((candidate) => candidate.id !== currentUserId && candidate.handle === cleanHandle)) {
      return { error: 'That username is already in use.' }
    }
    if (Object.values(accounts).some((candidate) => candidate.id !== currentUserId && candidate.email?.toLowerCase() === typed)) {
      return { error: 'That email belongs to another account.' }
    }
    const newPassword = String(patch.newPassword || '')
    let password = account.password
    if (newPassword) {
      if (String(patch.currentPassword || '') !== account.password) {
        return { error: 'Your current password does not match.' }
      }
      if (newPassword.length < 4) return { error: 'Use at least 4 characters for the new password.' }
      password = newPassword
    }
    setAccounts((previous) => ({
      ...previous,
      [currentUserId]: {
        ...previous[currentUserId],
        name: cleanName,
        handle: cleanHandle,
        email: typed,
        password,
        bio: String(patch.bio ?? account.bio ?? '').trim().slice(0, 160),
        avatarId: patch.avatarId ?? account.avatarId,
        av1: patch.avatar?.av1 || account.av1,
        av2: patch.avatar?.av2 || account.av2,
        initials: initials(cleanName),
        showActivity: patch.showActivity !== undefined ? Boolean(patch.showActivity) : account.showActivity !== false,
        allowInvites: patch.allowInvites !== undefined ? Boolean(patch.allowInvites) : account.allowInvites !== false,
      },
    }))
    showToast(newPassword ? 'Profile and password updated' : 'Profile saved')
    return {}
  }

  function showToast(message, tone = 'info') { notify(message, tone) }

  function lockToast() {
    showToast(LOCK_MESSAGE, 'lock')
  }

  function addRecent(trackId) {
    if (!trackId || trackId === 'empty') return
    setRecent((previous) => [trackId, ...previous.filter((id) => id !== trackId)].slice(0, 30))
  }

  function recordTasteSignal(type, payload = {}) {
    setTasteProfile((previous) => applyTasteSignal(previous, type, payload))
  }

  function recordSearchQuery(query) {
    const clean = safeText(query)
    if (!clean) return
    const match=rankBySearchSimilarity(Object.values(libraryRef.current),clean)[0]
    recordTasteSignal('search', { query: clean, track:match&&searchSimilarity(match,clean)>=.8?match:undefined })
  }

  async function autoplayTracks(seed) {
    if (settings.autoplay === false || !seed?.id) return []
    // Official Auto-Radio straight from YouTube Music's `next` endpoint. The
    // first row is the seed, so a station always continues with new songs.
    const videoId = seed.youtubeVideoId || await resolveVideoId(seed).catch(() => '')
    if (videoId) {
      const radio = rankListenerTracks(await fetchYtRadio(videoId, { limit: 25, artist: seed.artist }), {profile:tasteProfile,liked:likedSet,recent})
      if (radio.length) {
        radio.forEach((track) => rememberTrack(track))
        return radio
      }
    }
    const query = seed.artist ? `${seed.artist} songs` : 'trending Hindi hits'
    const tracks = await fetchJioSearch(query, 18, { fresh: true }).catch(() => [])
    tracks.forEach((track) => rememberTrack(track))
    return tracks
  }

  function removeRecentSearch(query) {
    setTasteProfile((previous) => ({
      ...previous,
      searches: previous.searches.filter((entry) => entry.query !== query),
      updatedAt: Date.now(),
    }))
  }

  function clearRecentSearches() {
    setTasteProfile((previous) => ({ ...previous, searches: [], updatedAt: Date.now() }))
  }

  function rememberTrack(candidate) {
    if (!candidate?.id) return
    const previous = libraryRef.current[candidate.id]
    const keepStream = audioRef.current && track?.id === candidate.id && previous?.streamUrl
    const entry = sanitizeTrack({ ...candidate, ...(keepStream ? {streamUrl:previous.streamUrl,status:previous.status,quality:previous.quality}:{}), status: keepStream ? previous.status : candidate.status || 'ready' })
    setLibrary((previous) => ({
      ...previous,
      [entry.id]: sanitizeTrack({ ...(previous[entry.id] || {}), ...entry }),
    }))
    saveLibraryEntry(entry.id, entry)
  }

  function pushSystemMessage(roomId, text) {
    const message = { id: uid('sys'), system: true, text, time: clockNow(), reactions: [] }
    setMessages((previous) => ({ ...previous, [roomId]: [...(previous[roomId] || []), message] }))
    channelRef.current?.postMessage({ type: 'chat', roomId, sender: tabIdRef.current, message })
  }

  function joinRoom(candidate, userId = currentUserId, options = {}) {
    if (!candidate?.id) return
    if (!userId) {
      requireAuth(
        { type: 'joinRoom', roomId: candidate.id, roomCode: candidate.code },
        `Log in to join ${candidate.name}.`,
      )
      return
    }
    const isMember = candidate.members?.includes(userId)
    const isAdmin = candidate.roles?.[userId] === 'admin' || candidate.dj === userId || candidate.createdBy === userId
    const invited = invitesRef.current.some((invite) => invite.roomId === candidate.id && invite.toUserId === userId)
    const accessGranted = !candidate.private || isMember || isAdmin || invited || acceptedInviteRoomsRef.current.has(candidate.id)
    if (!accessGranted) {
      setPasscodeRoomId(candidate.id)
      return
    }
    acceptedInviteRoomsRef.current.delete(candidate.id)
    const wasMember = candidate.members.includes(userId)
    const ownerId = candidate.ownerId || candidate.createdBy || candidate.dj
    const roles = { ...(candidate.roles || {}) }
    if (!roles[userId]) roles[userId] = ownerId === userId || candidate.dj === userId ? 'admin' : 'listener'
    if (ownerId === userId) roles[userId] = 'admin'
    const roleChanged = wasMember && candidate.roles?.[userId] !== roles[userId]
    const nextRoom = wasMember
      ? { ...candidate, roles }
      : { ...candidate, members: [...candidate.members, userId], roles }
    if (!wasMember || roleChanged) {
      setRooms((previous) => previous.map((room) => (room.id === candidate.id ? nextRoom : room)))
      // Cloud membership is established by setContext's join RPC. A listener
      // joining must never publish a queue command or claim the playback clock.
      if (!cloud.configured) {
        channelRef.current?.postMessage({ type: 'member-changed', roomId: candidate.id,
          joinedId: userId, sender: tabIdRef.current })
      }
      if (!wasMember && !cloud.configured) pushSystemMessage(candidate.id, `${accounts[userId]?.name || 'A listener'} joined ${candidate.name}`)
    }
    const changed = activeRoomId !== candidate.id
    if (changed) {
      if (activeRoomRef.current && viewRef.current === 'room') syncRoomClockFromPlayback()
      captureSoloSnapshot()
      audioRef.current?.pause()
      setIsPlaying(false)
      updatePlaybackProgress(0)
      setDuration(0)
      setDraft('')
      setReplyTo(null)
      setJoinPill(null)
      pendingSeekRef.current = null
      setRoomClock({
        roomId: candidate.id,
        index: 0,
        trackId: candidate.trackIds?.[0] || null,
        time: 0,
        isPlaying: false,
      })
    }
    activeRoomRef.current = candidate.id
    setActiveRoomId(candidate.id)
    setArtistProfile(null)
    setUserProfile(null)
    setCurrentByRoom((previous) => ({ ...previous, [candidate.id]: previous[candidate.id] || 0 }))
    if (!changed && viewRef.current !== 'room') {
      resumeRoomOnEntry(candidate.id)
    } else {
      setView('room')
      viewRef.current = 'room'
    }
    if (!options.fromRoute) {
      writeRoute(candidate.code ? `/room/${encodeURIComponent(candidate.code)}` : '/rooms')
    }
    if (typeof window !== 'undefined' && window.innerWidth > 1050) setChatOpen(true)
    if (changed) scheduleRoomSync(candidate.id)
    showToast(changed ? `Joined ${candidate.name}` : `You are already in ${candidate.name}`)
  }

  async function joinRoomByCode(value) {
    if(cloud.configured){try{const row=await cloud.join(normalizeRoomCode(value));const room=roomFromCloud(row);(row.queue||[]).forEach(rememberTrack);roomsRef.current=[...roomsRef.current.filter(r=>r.id!==room.id),room];setRooms(previous=>[...previous.filter(r=>r.id!==room.id),room]);joinRoom(room);setJoinRoomOpen(false);setPendingRoomCode('');return {}}catch(error){return {error:error.message}}}
    const compact = normalizeRoomCode(value)
    if (!compact) return { error: 'Enter a room code like ES-4829.' }
    const room = rooms.find((candidate) => (
      normalizeRoomCode(candidate.code) === compact || candidate.id === value.trim()
    ))
    if (!room) return { error: 'No room matches that code. Check it with the host.' }
    if (room.private) rememberBoundedId(acceptedInviteRoomsRef.current, room.id)
    joinRoom(room)
    setJoinRoomOpen(false)
    setPendingRoomCode('')
    return {}
  }

  function unlockPrivateRoom(value) {
    const room = rooms.find((candidate) => candidate.id === passcodeRoomId)
    if (!room) return { error: 'That room is no longer available.' }
    if (normalizeRoomCode(value) !== normalizeRoomCode(room.code)) {
      return { error: 'That passcode does not match. Ask the host for the ES-XXXX code.' }
    }
    rememberBoundedId(acceptedInviteRoomsRef.current, room.id)
    setPasscodeRoomId(null)
    joinRoom(room)
    return {}
  }

  function createRoom(input, options = {}) {
    if (!currentUserId) return null
    const gradient = ROOM_GRADIENTS.find((option) => option.id === input.gradient) || ROOM_GRADIENTS[0]
    let code = roomCode()
    while (rooms.some((room) => room.code === code)) code = roomCode()
    const starter = input.starterTrack && !input.starterTrack.preview && Number(input.starterTrack.duration) >= 60 ? sanitizeTrack(input.starterTrack) : null
    if (starter) rememberTrack(starter)
    const trackIds = starter ? [starter.id] : (input.trackIds || []).filter(id => library[id] && Number(library[id].duration) >= 60).slice(0,1)
    const room = {
      id: uid('room'),
      name: String(input.name || '').trim(),
      tagline: String(input.tagline || '').trim() || 'A room built for the moment.',
      description: String(input.description || '').trim() || String(input.tagline || '').trim() || 'A fresh listening room on EchoSync.',
      accent: gradient.accent,
      accent2: gradient.accent2,
      c1: gradient.c1,
      c2: gradient.c2,
      trackIds,
      members: [currentUserId],
      roles: { [currentUserId]: 'admin' },
      requests: [],
      private: Boolean(input.private),
      isPrivate: Boolean(input.private),
      vibe: String(input.vibe || input.tagline || 'Open canvas').trim() || 'Open canvas',
      dj: currentUserId,
      code,
      leader: currentUserId,
      ownerId: currentUserId,
      createdBy: currentUserId,
      hostName: currentUser?.name || '',
      ownerHandle: currentUser?.handle ? `@${String(currentUser.handle).replace(/^@/, '')}` : '',
      createdAt: Date.now(),
      currentTrack: trackIds[0] || null,
    }
    captureSoloSnapshot()
    audioRef.current?.pause()
    setIsPlaying(false)
    updatePlaybackProgress(0)
    setDuration(0)
    pendingSeekRef.current = null
    setRooms((previous) => [...previous, room])
    setCurrentByRoom((previous) => ({ ...previous, [room.id]: 0 }))
    activeRoomRef.current = room.id
    setActiveRoomId(room.id)
    setArtistProfile(null)
    setUserProfile(null)
    setView('room')
    viewRef.current = 'room'
    setRoomEditor(null)
    writeRoute(`/room/${encodeURIComponent(room.code)}`)
    if (typeof window !== 'undefined' && window.innerWidth > 1050) setChatOpen(true)
    channelRef.current?.postMessage({ type: 'room-added', sender: tabIdRef.current, room })
    pushSystemMessage(room.id, `${currentUser?.name || 'You'} created this room · invite code ${room.code}`)
    if (starter) ensurePlayable(starter).then(ready => { if (ready && activeRoomRef.current === room.id) beginPlayback(room.id, [ready.id], 0, ready) })
    if (!options.silent) showToast(`Room created — invite code ${room.code}`)
    return room
  }

  function updateRoom(patch) {
    const owner = activeRoom && (activeRoom.ownerId || activeRoom.createdBy) === currentUserId
    if (!activeRoom || (!canModerate && !owner)) {
      lockToast()
      return
    }
    let nextCode = activeRoom.code
    if (patch.code) {
      nextCode = normalizeRoomCode(patch.code)
      while (rooms.some((room) => room.id !== activeRoom.id && normalizeRoomCode(room.code) === nextCode)) {
        nextCode = roomCode()
      }
    }
    const nextTrackIds = Array.isArray(patch.trackIds) && patch.trackIds.length
      ? patch.trackIds
      : activeRoom.trackIds
    const nextRoom = {
      ...activeRoom,
      ...patch,
      code: nextCode,
      trackIds: nextTrackIds,
      private: patch.private ?? activeRoom.private,
      isPrivate: patch.private ?? activeRoom.isPrivate,
      vibe: patch.vibe ?? activeRoom.vibe,
      ownerId: activeRoom.ownerId || activeRoom.createdBy || currentUserId,
      currentTrack: nextTrackIds[0] || activeRoom.currentTrack || null,
    }
    setRooms((previous) => previous.map((room) => (room.id === nextRoom.id ? nextRoom : room)))
    broadcastRoom(nextRoom)
    if (Array.isArray(patch.trackIds)) {
      setCurrentByRoom((previous) => ({ ...previous, [nextRoom.id]: 0 }))
      pendingSeekRef.current = 0
      updatePlaybackProgress(0)
      announce({ index: 0, isPlaying: false, time: 0 })
      setIsPlaying(false)
      audioRef.current?.pause()
    }
    pushSystemMessage(nextRoom.id, `${currentUser?.name || 'Admin'} updated the room settings`)
    setRoomEditor(null)
    showToast('Room updated')
  }

  function deleteRoom(target) {
    const room = target?.id ? (roomsRef.current.find((item) => item.id === target.id) || target) : activeRoom
    const owner = room && (room.ownerId || room.createdBy) === currentUserId
    const moderator = room && room.id === activeRoomRef.current && canModerate
    if (!room || (!owner && !moderator)) {
      lockToast()
      return
    }
    const roomId = room.id
    setRooms((previous) => previous.filter((item) => item.id !== roomId))
    setInvites((previous) => previous.filter((invite) => invite.roomId !== roomId))
    setMessages((previous) => {
      const next = { ...previous }
      delete next[roomId]
      return next
    })
    setUnreadRoomCounts((previous) => {
      const next = { ...previous }
      delete next[roomId]
      return next
    })
    clearRoomPreview(roomId)
    if (activeRoomRef.current === roomId) {
      leaveRoomPlayback()
      setView('rooms')
      viewRef.current = 'rooms'
      writeRoute('/rooms')
      setMembersOpen(false)
    }
    setRoomEditor(null)
    channelRef.current?.postMessage({ type: 'room-deleted', sender: tabIdRef.current, roomId })
    showToast('Room deleted')
  }

  function inviteUser(query) {
    if (!activeRoom || !canModerate) {
      lockToast()
      return false
    }
    const raw = String(query || '').trim()
    if (!raw) return false
    const needle = raw.toLowerCase().replace(/^@/, '')
    const target = Object.values(accounts).find((account) => (
      account.handle?.toLowerCase() === needle
      || account.email?.toLowerCase() === raw.toLowerCase()
      || account.name?.toLowerCase() === needle
    ))
    if (!target) {
      showToast('No registered listener matches that search.', 'lock')
      return false
    }
    if (target.id === currentUserId) {
      showToast('You are already in this room.', 'lock')
      return false
    }
    if (activeRoom.members.includes(target.id)) {
      showToast(`${target.name} is already in ${activeRoom.name}.`, 'lock')
      return false
    }
    if (target.allowInvites === false) {
      showToast(`${target.name} is not accepting direct room invites.`, 'lock')
      return false
    }
    const duplicate = invitesRef.current.some((invite) => (
      invite.roomId === activeRoom.id && invite.toUserId === target.id
    ))
    if (duplicate) {
      showToast(`${target.name} already has a pending invite.`, 'lock')
      return false
    }
    const invite = {
      id: uid('invite'),
      roomId: activeRoom.id,
      roomName: activeRoom.name,
      roomCode: activeRoom.code,
      fromId: currentUserId,
      fromHandle: currentUser?.handle || 'listener',
      toUserId: target.id,
      createdAt: Date.now(),
    }
    setInvites((previous) => [...previous, invite])
    channelRef.current?.postMessage({ type: 'invite', sender: tabIdRef.current, invite })
    pushSystemMessage(activeRoom.id, `${currentUser?.name || 'An admin'} invited ${target.name}`)
    showToast(`Invite sent to ${target.name}`)
    return true
  }

  function inviteLoungeUser(userId) {
    if (requireAuth(null, 'Log in to invite someone to a private room.')) return false
    if (!currentUser || !userId) return false
    const target = accounts[userId] || publicUsers[userId]
    if (!target) {
      showToast('That listener is no longer available.', 'lock')
      return false
    }
    if (target.id === currentUserId) {
      showToast('That is you.')
      return false
    }
    if (target.allowInvites === false) {
      showToast(`${target.name} is not accepting direct room invites.`, 'lock')
      return false
    }
    if (loungeInviteGuardRef.current.has(target.id)) return false
    loungeInviteGuardRef.current.add(target.id)
    setLoungeInvitingId(target.id)
    const timer = setTimeout(() => {
      loungeInviteGuardRef.current.delete(target.id)
      setLoungeInvitingId((current) => (current === target.id ? '' : current))
    }, 4000)
    let room = null
    if (activeRoom && activeRoom.private && role === 'admin' && viewRef.current === 'room') {
      room = activeRoom
    } else {
      const myHandle = currentUser.handle || 'listener'
      const theirHandle = target.handle || 'listener'
      room = createRoom({
        name: `@${myHandle} × @${theirHandle} Lounge`,
        tagline: 'A private listening room, opened from the Public Lounge.',
        description: `A private room for @${myHandle} and @${theirHandle}.`,
        gradient: 'midnight',
        private: true,
      }, { silent: true })
    }
    if (!room) {
      clearTimeout(timer)
      loungeInviteGuardRef.current.delete(target.id)
      setLoungeInvitingId('')
      return false
    }
    if (room.members.includes(target.id)) {
      showToast(`${target.name} is already in ${room.name}.`, 'lock')
      clearTimeout(timer)
      loungeInviteGuardRef.current.delete(target.id)
      setLoungeInvitingId('')
      return false
    }
    const duplicate = invitesRef.current.some((invite) => (
      invite.roomId === room.id && invite.toUserId === target.id
    ))
    if (duplicate) {
      showToast(`${target.name} already has a pending invite to ${room.name}.`, 'lock')
      clearTimeout(timer)
      loungeInviteGuardRef.current.delete(target.id)
      setLoungeInvitingId('')
      return false
    }
    if (room === activeRoom && viewRef.current !== 'room') {
      setView('room')
      viewRef.current = 'room'
    }
    const invite = {
      id: uid('invite'),
      roomId: room.id,
      roomName: room.name,
      roomCode: room.code,
      fromId: currentUserId,
      fromHandle: currentUser.handle || 'listener',
      toUserId: target.id,
      createdAt: Date.now(),
    }
    setInvites((previous) => [...previous, invite])
    channelRef.current?.postMessage({ type: 'room-invite', sender: tabIdRef.current, invite })
    pushSystemMessage(room.id, `${currentUser.name || 'An admin'} invited ${target.name}`)
    showToast(`Invited @${target.handle || target.name} to ${room.name}`)
    closeLounge()
    clearTimeout(timer)
    setTimeout(() => {
      loungeInviteGuardRef.current.delete(target.id)
      setLoungeInvitingId((current) => (current === target.id ? '' : current))
    }, 1100)
    return true
  }

  function resolveInvite(inviteId, accepted) {
    const invite = invitesRef.current.find((item) => item.id === inviteId)
    setInvites((previous) => previous.filter((item) => item.id !== inviteId))
    channelRef.current?.postMessage({ type: 'invite-resolved', sender: tabIdRef.current, inviteId })
    if (!invite || !accepted) return
    const room = roomsRef.current.find((candidate) => candidate.id === invite.roomId || candidate.code === invite.roomCode)
    if (!room) {
      showToast('That room is no longer available.', 'lock')
      return
    }
    rememberBoundedId(acceptedInviteRoomsRef.current, room.id)
    joinRoom(room)
  }

  function requestRole() {
    if (!activeRoom || role !== 'listener') return
    const existing = (activeRoom.requests || []).find((request) => request.userId === currentUserId)
    if (existing) {
      showToast('Your role request is still pending.')
      return
    }
    const request = {
      id: uid('req'),
      userId: currentUserId,
      requested: 'dj',
      at: Date.now(),
    }
    const nextRoom = { ...activeRoom, requests: [...(activeRoom.requests || []), request] }
    setRooms((previous) => previous.map((room) => (room.id === nextRoom.id ? nextRoom : room)))
    channelRef.current?.postMessage({ type: 'ROLE_REQUEST', sender: tabIdRef.current, roomId: nextRoom.id, request })
    showToast('Request sent — a room Admin will review it.')
  }

  function resolveRoleRequest(requestId, approve) {
    if (!activeRoom || !canModerate) {
      lockToast()
      return
    }
    const request = (activeRoom.requests || []).find((item) => item.id === requestId)
    if (!request) return
    const roles = { ...(activeRoom.roles || {}) }
    if (approve) {
      if (request.requested !== 'dj' || !activeRoom.members.includes(request.userId) ||
          (roles[request.userId] || 'listener') !== 'listener') {
        showToast('This request is no longer valid.')
        return
      }
      roles[request.userId] = 'dj'
    }
    const nextRoom = {
      ...activeRoom,
      roles,
      requests: activeRoom.requests.filter((item) => item.id !== requestId),
    }
    setRooms((previous) => previous.map((room) => (room.id === nextRoom.id ? nextRoom : room)))
    broadcastRoom(nextRoom)
    const targetName = accounts[request.userId]?.name || 'A member'
    pushSystemMessage(
      nextRoom.id,
      approve
        ? `${targetName} is now ${request.requested === 'admin' ? 'Admin' : 'DJ'} in ${nextRoom.name}`
        : `Role request from ${targetName} was declined`,
    )
    showToast(approve ? 'Request approved' : 'Request declined')
  }

  function assignRole(userId, nextRole) {
    if (!activeRoom || !canModerate) {
      lockToast()
      return
    }
    if (!activeRoom.members.includes(userId) || !['admin', 'dj', 'listener'].includes(nextRole)) return
    const roles = { ...(activeRoom.roles || {}), [userId]: nextRole }
    if (!activeRoom.members.some(id => roles[id] === 'admin')) {
      showToast('A room needs at least one Admin.', 'lock')
      return
    }
    const nextRoom = { ...activeRoom, roles, requests: (activeRoom.requests || []).filter(r => r.userId !== userId) }
    setRooms((previous) => previous.map((room) => (room.id === nextRoom.id ? nextRoom : room)))
    broadcastRoom(nextRoom)
    pushSystemMessage(nextRoom.id, `${accounts[userId]?.name || 'A member'} is now ${ROLE_COPY[nextRole]?.label || 'Listener'}`)
    showToast('Role updated')
  }

  function kickMember(userId) {
    if (!activeRoom || !canModerate || userId === currentUserId) {
      lockToast()
      return
    }
    const roles = { ...(activeRoom.roles || {}) }
    delete roles[userId]
    const nextRoom = {
      ...activeRoom,
      members: activeRoom.members.filter((id) => id !== userId),
      roles,
      requests: (activeRoom.requests || []).filter((request) => request.userId !== userId),
    }
    if (!Object.values(roles).includes('admin') && nextRoom.members[0]) {
      roles[nextRoom.members[0]] = 'admin'
    }
    setRooms((previous) => previous.map((room) => (room.id === nextRoom.id ? nextRoom : room)))
    broadcastRoom(nextRoom)
    pushSystemMessage(nextRoom.id, `Admin removed ${accounts[userId]?.name || 'a member'} from the room`)
    showToast('Member removed')
  }

  function requestLeaveRoom() {
    if (!activeRoom) return
    const others = role === 'admin' ? activeRoom.members.filter(id => id !== currentUserId) : []
    setLeavePrompt({ roomId:activeRoom.id, members:others, isAdmin:role === 'admin' })
  }
  function keepRoomInBackground() {
    setLeavePrompt(null); setFullPlayer(false); setView('home'); viewRef.current='home'; writeRoute('/')
  }

  function confirmLeaveRoom(assigneeId) {
    if (!activeRoom) return
    setLeavePrompt(null)
    leaveRoom(assigneeId)
  }

  function leaveRoom(assigneeId = null) {
    if (!activeRoom) return
    const roomId = activeRoom.id
    const roles = { ...(activeRoom.roles || {}) }
    const members = activeRoom.members.filter((id) => id !== currentUserId)
    // Keep the owner's role so a Rejoin always restores Admin, then make sure
    // any remaining member can still control the room.
    const ownerId = activeRoom.ownerId || activeRoom.createdBy
    if (roles[currentUserId] === 'admin' && currentUserId !== ownerId) delete roles[currentUserId]
    if (ownerId) roles[ownerId] = roles[ownerId] || 'admin'
    if (assigneeId && members.includes(assigneeId)) roles[assigneeId] = 'admin'
    if (members.length && !members.some((id) => roles[id] === 'admin')) roles[members[0]] = 'admin'
    const nextRoom = { ...activeRoom, members, roles }
    setRooms((previous) => previous.map((room) => (room.id === roomId ? nextRoom : room)))
    if (!cloud.configured && !assigneeId && role === 'listener' && members.some(id => activeRoom.roles[id] === 'admin')) {
      channelRef.current?.postMessage({ type: 'member-changed', roomId, leftId: currentUserId, sender: tabIdRef.current })
    } else {
      broadcastRoom(nextRoom)
    }
    if (assigneeId) pushSystemMessage(roomId, `${accounts[assigneeId]?.name || 'A member'} is now Admin`)
    if (members.length) pushSystemMessage(roomId, `${currentUser?.name || 'A listener'} left ${activeRoom.name}`)
    setLeavePrompt(null)
    leaveRoomPlayback()
    setView('rooms')
    viewRef.current = 'rooms'
    setUnreadRoomCounts((previous) => {
      const next = { ...previous }
      delete next[roomId]
      return next
    })
    clearRoomPreview(roomId)
    setMembersOpen(false)
    setSettingsOpen(false)
    setDraft('')
    setReplyTo(null)
    showToast('You left the room')
  }

  function broadcastTyping(isTyping) {
    if (!activeRoomId || !currentUserId) return
    channelRef.current?.postMessage({
      type: 'typing',
      sender: tabIdRef.current,
      roomId: activeRoomId,
      userId: currentUserId,
      typing: Boolean(isTyping),
    })
  }

  function handleDraft(value) {
    setDraft(value)
    if (!activeRoomId) return
    clearTimeout(typingTimerRef.current)
    if (value.trim()) {
      broadcastTyping(true)
      typingTimerRef.current = setTimeout(() => broadcastTyping(false), 1800)
    } else {
      broadcastTyping(false)
    }
  }

  function clearRoomPreview(roomId) {
    if (!roomId) return
    clearTimeout(roomPreviewTimersRef.current[roomId])
    delete roomPreviewTimersRef.current[roomId]
    setLatestRoomPreview((previous) => {
      if (!previous[roomId]) return previous
      const next = { ...previous }
      delete next[roomId]
      return next
    })
  }

  function rememberRoomUnread(roomId, message) {
    if (!roomId || !message || message.author === currentUserId) return
    if (messagesRef.current[roomId]?.some(item => item.id === message.id)) return
    const member = memberIndexRef.current[message.author]
    const sender = message.userName || member?.name || member?.handle || 'Someone'
    const rawText = message.type === 'voice' ? '🎙️ Voice note' : String(message.text || 'New message')
    const text = rawText.replace(/\s+/g, ' ').trim().slice(0, 74)
    const source = roomsRef.current.find(room=>room.id===roomId)
    if (roomId !== activeRoomRef.current && !source?.members?.includes(currentUserRef.current?.id)) return
    alertChat(roomId,()=>activeRoomRef.current===roomId?openRoomChat():navigateView('rooms'))
    if (roomId === activeRoomRef.current && chatOpenRef.current && !document.hidden) return
    if(!isMuted(roomId))showToast({title:'@' + (message.authorHandle || member?.handle || sender) + (source?.name?' · '+source.name:''), subtitle:text, category:'chat', action:{label:'Open Chat',onClick:()=>{
      setQueueOpen(false)
      if (activeRoomRef.current===roomId) openRoomChat()
      else navigateView('rooms')
    }}})
    setUnreadRoomCounts((previous) => ({
      ...previous,
      [roomId]: Math.min(99, (previous[roomId] || 0) + 1),
    }))
    setLatestRoomPreview((previous) => ({
      ...previous,
      [roomId]: { id: message.id, sender, text },
    }))
    clearTimeout(roomPreviewTimersRef.current[roomId])
    roomPreviewTimersRef.current[roomId] = setTimeout(() => {
      setLatestRoomPreview((previous) => {
        if (!previous[roomId]) return previous
        const next = { ...previous }
        delete next[roomId]
        return next
      })
      delete roomPreviewTimersRef.current[roomId]
    }, 6000)
  }

  function rememberLoungeUnread(message) {
    if (!message || message.author === currentUserRef.current?.id) return
    const sender = message.authorHandle || 'listener'
    const rawText = message.type === 'voice' ? '🎙️ Voice note' : String(message.text || 'New message')
    const text = rawText.replace(/\s+/g, ' ').trim().slice(0, 74)
    const handle = currentUserRef.current?.handle?.toLowerCase()
    const viewer = currentUserRef.current?.id
    const reply = viewer && message.replyTo?.id && loungeMessagesRef.current.some(
      original => original.id === message.replyTo.id && original.author === viewer && isFreshLoungeMessage(original)
    )
    const mentioned = handle && rawText.match(/(?<![\w@.-])@[\w-]+(?:\.[\w-]+)*/g)?.some(tag=>tag.slice(1).toLowerCase()===handle)
    if (mentioned && !loungeMessagesRef.current.some(item=>item.id===message.id)) alertChat(null,openLounge)
    if (loungeOpenRef.current && document.visibilityState === 'visible') return
    if (!isMuted(null) && (reply || mentioned)) {
      showToast({title:reply?'Reply in Public Lounge':'Mention in Public Lounge',subtitle:text,category:'chat',action:{label:'Open',onClick:()=>{setQueueOpen(false);openLounge()}}})
    }
    setLoungeUnreadCount((previous) => {
      const next = Math.min(999, previous + 1)
      loungeUnreadRef.current = next
      return next
    })
    setLatestLoungePreview({ id: message.id, sender, text })
    clearTimeout(loungePreviewTimerRef.current)
    loungePreviewTimerRef.current = setTimeout(() => setLatestLoungePreview(null), 6000)
  }

  function upsertLoungeMessage(message) {
    const normalized = normalizeLoungeMessage(message)
    if (!normalized || !isFreshLoungeMessage(normalized)) return
    setLoungeMessages((previous) => {
      const index = previous.findIndex((item) => item.id === normalized.id)
      const next = index >= 0
        ? previous.map((item) => (item.id === normalized.id ? { ...item, ...normalized } : item))
        : [...previous, normalized]
      return next.filter(message => isFreshLoungeMessage(message)).slice(-LOUNGE_MESSAGE_LIMIT)
    })
  }

  function applyLoungeReaction({ messageId, emoji, userId, userName, active }) {
    if (!messageId || !emoji || !userId) return
    setLoungeMessages((previous) => previous.map((message) => {
      if (message.id !== messageId) return message
      const reactions = (message.reactions || []).map((reaction) => ({
        ...reaction,
        userIds: Array.isArray(reaction.userIds) ? [...reaction.userIds] : [],
      }))
      const index = reactions.findIndex((reaction) => reaction.emoji === emoji)
      if (active) {
        if (index >= 0) {
          const reaction = reactions[index]
          if (!reaction.userIds.includes(userId)) {
            reaction.userIds.push(userId)
            reaction.count = Math.max(reaction.count + 1, reaction.userIds.length)
          }
        } else {
          reactions.push({ emoji, count: 1, userIds: [userId], users: userName ? [{ id: userId, name: userName }] : [] })
        }
      } else if (index >= 0) {
        const reaction = reactions[index]
        const hadUser = reaction.userIds.includes(userId)
        reaction.userIds = reaction.userIds.filter((id) => id !== userId)
        if (hadUser) reaction.count = Math.max(reaction.userIds.length, reaction.count - 1)
        if (!reaction.userIds.length) reactions.splice(index, 1)
      }
      return { ...message, reactions }
    }))
  }

  function removeLoungeMessage(messageId) {
    if (!messageId) return
    setLoungeMessages((previous) => previous.filter((message) => message.id !== messageId))
  }

  function openLounge() {
    if (requireAuth({ type: 'lounge' }, 'Log in to join the Public Lounge conversation.')) return
    setQueueOpen(false)
    setLoungeOpen(true)
    setChatOpen(false)
    setSidebarOpen(false)
    setLoungeUnreadCount(0)
    loungeUnreadRef.current = 0
    setLatestLoungePreview(null)
    clearTimeout(loungePreviewTimerRef.current)
  }

  function closeLounge() {
    setLoungeOpen(false)
    setLoungeVoicePlaying(false)
  }

  function openRoomChat(tab = 'chat') {
    setQueueOpen(false)
    setSidebarOpen(false)
    setLoungeOpen(false)
    setChatOpen(true)
    setActiveTab(tab)
  }

  function handleLoungeDraft(value) {
    setLoungeDraft(value)
    if (!currentUserId || !value.trim()) return
    const now = Date.now()
    if (now - lastLoungeTypingRef.current < 900) return
    lastLoungeTypingRef.current = now
    channelRef.current?.postMessage({
      type: 'lounge-typing',
      sender: tabIdRef.current,
      userId: currentUserId,
      userName: currentUser?.name || 'Listener',
      authorHandle: currentUser?.handle || 'listener',
    })
  }

  const [sendStates,setSendStates] = useState({})
  const unsettled=useRef(new Set())
  useEffect(()=>{unsettled.current.clear();setSendStates({})},[currentUserId])
  async function deliverMessage(message,roomId) {
    if(message.author!==currentUserId)return false
    const update=status=>setSendStates(old=>{
      const next={...old}
      if(status)next[message.id]=status
      else delete next[message.id]
      return next
    })
    unsettled.current.add(message.id)
    update('sending')
    try {
      const ok=await channelRef.current?.postMessage({type:roomId?'chat':'lounge-message',roomId,sender:tabIdRef.current,message})
      if(!ok)throw new Error('Not sent')
      unsettled.current.delete(message.id)
      update(null)
      return true
    } catch { update('failed'); return false }
  }
  const chatActions={
    sendStates, retry:deliverMessage, room:activeRoom,
    async edit(message,text,roomId){
      if(message.author!==currentUserId || !text.trim())return false
      if(cloud.configured){
        const client=await getSupabaseClient()
        const {data,error}=await client.rpc('echosync_edit_text',{p_id:message.id,p_text:text.trim(),p_previous:message.text})
        if(error || !data)return false
      }
      const edited={...message,text:text.trim()}
      if(roomId)setMessages(old=>({...old,[roomId]:(old[roomId]||[]).map(m=>m.id===message.id?{...m,text:edited.text}:m)}))
      else upsertLoungeMessage(edited)
      if(!cloud.configured)channelRef.current?.postMessage({type:roomId?'chat-updated':'lounge-message',roomId,sender:tabIdRef.current,message:edited})
      return true
    },
    async forward(text,roomId,id){
      if(!currentUserId || !text.trim() || text.length>(roomId?500:1000) || (roomId && roomId!==activeRoomId))return false
      const message={id,author:currentUserId,userName:currentUser.name,authorHandle:currentUser.handle,text,time:clockNow(),createdAt:Date.now(),reactions:[]}
      if(!await deliverMessage(message,roomId))return false
      if(roomId)setMessages(old=>({...old,[roomId]:[...(old[roomId]||[]).filter(m=>m.id!==id),message]}))
      else upsertLoungeMessage(message)
      return true
    },
    forwardId:()=>uid('forward')
  }
  function sendLoungeMessage() {
    if (!loungeDraft.trim()) return
    if (requireAuth(null, 'Log in to join the Public Lounge conversation.')) return
    if (!currentUser) return
    const replySnapshot = loungeReplyTo
      ? {
          id: loungeReplyTo.id,
          name: loungeReplyTo.name,
          handle: loungeReplyTo.handle,
          text: loungeReplyTo.text.slice(0, 180),
        }
      : null
    const message = {
      id: uid('lounge'),
      author: currentUserId,
      userName: currentUser.name || 'Listener',
      authorHandle: currentUser.handle || 'listener',
      text: loungeDraft.trim().slice(0, 1000),
      time: clockNow(),
      createdAt: Date.now(),
      reactions: [],
      read: true,
      ...(replySnapshot ? { replyTo: replySnapshot } : {}),
    }
    upsertLoungeMessage(message)
    deliverMessage(message,null)
    setLoungeDraft('')
    setLoungeReplyTo(null)
  }

  async function sendLoungeVoiceNote({ dataUrl, duration, waveform }) {
    if(cloud.configured)dataUrl=await cloud.uploadVoice(dataUrl)
    if (!dataUrl) return
    if (requireAuth(null, 'Log in to send a voice note in the Public Lounge.')) return
    if (!currentUser) return
    const replySnapshot = loungeReplyTo
      ? {
          id: loungeReplyTo.id,
          name: loungeReplyTo.name,
          handle: loungeReplyTo.handle,
          text: loungeReplyTo.text || 'Voice note',
        }
      : null
    const message = {
      id: uid('lounge'),
      author: currentUserId,
      userName: currentUser.name || 'Listener',
      authorHandle: currentUser.handle || 'listener',
      type: 'voice',
      text: '',
      voiceData: dataUrl,
      duration: Math.max(1, Math.min(45, Number(duration) || 1)),
      waveform: Array.isArray(waveform) ? waveform : [],
      time: clockNow(),
      createdAt: Date.now(),
      reactions: [],
      read: true,
      ...(replySnapshot ? { replyTo: replySnapshot } : {}),
    }
    upsertLoungeMessage(message)
    deliverMessage(message,null)
    setLoungeReplyTo(null)
  }

  function reactToLoungeMessage(messageId, emoji) {
    if (!emoji) return
    if (requireAuth(null, 'Log in to react in the Public Lounge.')) return
    if (!currentUser) return
    const message = loungeMessagesRef.current.find((item) => item.id === messageId)
    if (!message) return
    const reaction = (message.reactions || []).find((item) => item.emoji === emoji)
    const active = !(reaction?.userIds || []).includes(currentUserId)
    applyLoungeReaction({
      messageId,
      emoji,
      userId: currentUserId,
      userName: currentUser.name,
      active,
    })
    channelRef.current?.postMessage({
      type: 'lounge-reaction',
      sender: tabIdRef.current,
      messageId,
      emoji,
      userId: currentUserId,
      userName: currentUser.name || 'Listener',
      active,
    })
  }

  function deleteLoungeMessage(messageId) {
    if (!currentUser) return
    const message = loungeMessagesRef.current.find((item) => item.id === messageId)
    if (!message || message.author !== currentUser.id) return
    removeLoungeMessage(messageId)
    channelRef.current?.postMessage({
      type: 'lounge-delete',
      sender: tabIdRef.current,
      messageId,
    })
    showToast('Lounge message deleted')
  }

  function sendMessage() {
    if (!activeRoom || !currentUserId || !draft.trim()) return
    const replySnapshot = replyTo
      ? { id: replyTo.id, name: replyTo.name, handle: replyTo.handle, text: replyTo.text.slice(0, 140) }
      : null
    const message = {
      id: uid('msg'),
      author: currentUserId,
      userName: currentUser?.name || 'Listener',
      text: draft.trim().slice(0, 500),
      time: clockNow(),
      reactions: [],
      read: false,
      createdAt: Date.now(),
      ...(replySnapshot ? { replyTo: replySnapshot } : {}),
    }
    setMessages((previous) => ({ ...previous, [activeRoomId]: [...(previous[activeRoomId] || []), message] }))
    deliverMessage(message,activeRoomId)
    setDraft('')
    setReplyTo(null)
    clearTimeout(typingTimerRef.current)
    broadcastTyping(false)
  }

  async function sendVoiceNote({ dataUrl, duration, waveform }) {
    if(cloud.configured)dataUrl=await cloud.uploadVoice(dataUrl)
    if (!activeRoom || !currentUserId || !dataUrl) return
    const replySnapshot = replyTo
      ? { id: replyTo.id, name: replyTo.name, handle: replyTo.handle, text: replyTo.text || 'Voice note' }
      : null
    const message = {
      id: uid('msg'),
      author: currentUserId,
      userName: currentUser?.name || 'Listener',
      type: 'voice',
      text: '',
      voiceData: dataUrl,
      duration: Math.max(1, Number(duration) || 1),
      waveform: Array.isArray(waveform) ? waveform : [],
      time: clockNow(),
      reactions: [],
      read: false,
      createdAt: Date.now(),
      ...(replySnapshot ? { replyTo: replySnapshot } : {}),
    }
    setMessages((previous) => ({ ...previous, [activeRoomId]: [...(previous[activeRoomId] || []), message] }))
    deliverMessage(message,activeRoomId)
    setReplyTo(null)
    clearTimeout(typingTimerRef.current)
    broadcastTyping(false)
  }

  function deleteMessage(messageId) {
    if (!activeRoomId) return
    setMessages((previous) => ({
      ...previous,
      [activeRoomId]: (previous[activeRoomId] || []).filter((message) => message.id !== messageId),
    }))
    channelRef.current?.postMessage({
      type: 'chat-delete',
      roomId: activeRoomId,
      sender: tabIdRef.current,
      messageId,
    })
    showToast('Message deleted')
  }

  function reactToMessage(messageId, emoji) {
    if (!activeRoomId) return
    const list = messagesRef.current[activeRoomId] || []
    const message = list.find((item) => item.id === messageId)
    if (!message) return
    if(cloud.configured){const existing=(message.reactions||[]).find(r=>r.emoji===emoji);channelRef.current?.postMessage({type:'chat-reaction',roomId:activeRoomId,sender:tabIdRef.current,messageId,emoji,active:!existing?.userIds?.includes(currentUserId)});return}
    const reactions = (message.reactions || []).map((reaction) => ({ ...reaction }))
    const found = reactions.findIndex((reaction) => reaction.emoji === emoji)
    if (found >= 0) {
      const existing = reactions[found]
      if (existing.mine) {
        if (existing.count <= 1) reactions.splice(found, 1)
        else reactions[found] = { ...existing, count: existing.count - 1, mine: false }
      } else {
        reactions[found] = { ...existing, count: existing.count + 1, mine: true }
      }
    } else {
      reactions.push({ emoji, count: 1, mine: true })
    }
    const updated = { ...message, reactions }
    setMessages((previous) => ({
      ...previous,
      [activeRoomId]: (previous[activeRoomId] || []).map((item) => (item.id === messageId ? updated : item)),
    }))
    channelRef.current?.postMessage({
      type: 'chat-updated',
      roomId: activeRoomId,
      sender: tabIdRef.current,
      message: updated,
    })
  }

  function rememberPlaylistTrack(candidate) {
    if (!candidate?.id) return
    rememberTrack(candidate)
  }

  function openCreatePlaylist(candidate = null) {
    if (requireAuth({ type: 'createPlaylist', track: candidate }, 'Log in to create playlists.')) return
    setPendingPlaylistTrack(candidate)
    setPlaylistDialog({ mode: 'create', playlist: null })
  }

  function openEditPlaylist(playlist) {
    if (requireAuth({ type: 'library' }, 'Log in to edit playlists.')) return
    setPendingPlaylistTrack(null)
    setPlaylistDialog({ mode: 'edit', playlist })
  }

  function submitPlaylist({ name, description }) {
    if (!currentUserId) return
    if (playlistDialog?.mode === 'edit' && playlistDialog.playlist) {
      const id = playlistDialog.playlist.id
      setPlaylists((previous) => previous.map((playlist) => (
        playlist.id === id ? { ...playlist, name, description } : playlist
      )))
      showToast('Playlist updated')
    } else {
      const playlist = {
        id: uid('playlist'),
        name,
        description,
        trackIds: pendingPlaylistTrack ? [pendingPlaylistTrack.id] : [],
        createdAt: Date.now(),
        visibility: settings.defaultPlaylistPublic === false ? 'private' : 'public',
      }
      if (pendingPlaylistTrack) {
        rememberPlaylistTrack(pendingPlaylistTrack)
        recordTasteSignal('playlist', { track: pendingPlaylistTrack })
      }
      setPlaylists((previous) => [playlist, ...previous])
      setActivePlaylistId(playlist.id)
      navigateView('library')
      showToast('Playlist created')
    }
    setPlaylistDialog(null)
    setPendingPlaylistTrack(null)
  }

  function deletePlaylist(playlist) {
    if (!playlist) return
    setPlaylists((previous) => previous.filter((item) => item.id !== playlist.id))
    if (activePlaylistId === playlist.id) setActivePlaylistId(null)
    showToast('Playlist deleted')
  }

  function addTrackToPlaylist(playlistId, candidate) {
    if (!candidate?.id) return
    rememberPlaylistTrack(candidate)
    const playlist = playlists.find((item) => item.id === playlistId)
    const alreadyAdded = Boolean(playlist?.trackIds.includes(candidate.id))
    setPlaylists((previous) => previous.map((item) => (
      item.id === playlistId && !item.trackIds.includes(candidate.id)
        ? { ...item, trackIds: [...item.trackIds, candidate.id] }
        : item
    )))
    if (!alreadyAdded) recordTasteSignal('playlist', { track: candidate })
    showToast(`Added to ${playlist?.name || 'playlist'}`)
    setAddTrack(null)
  }

  function removeTrackFromPlaylist(playlistId, trackId) {
    setPlaylists((previous) => previous.map((playlist) => (
      playlist.id === playlistId
        ? { ...playlist, trackIds: playlist.trackIds.filter((id) => id !== trackId) }
        : playlist
    )))
    showToast('Removed from playlist')
  }

  async function sharePlaylist(playlist) {
    try {
      const client=await getSupabaseClient()
      if(!client || !currentUser?.cloud){showToast('Sign in to a cloud account to share this playlist');return}
      const session=await client.auth.getSession()
      if(session.error || !session.data?.session?.user)throw new Error('Sign in to share this playlist')
      const result=await client.from('playlists').upsert({id:playlist.id,owner_id:session.data.session.user.id,name:playlist.name,description:playlist.description||'',visibility:'public',tracks:playlist.trackIds.map(id=>libraryRef.current[id]).filter(Boolean).map(track=>sanitizeTrack({...track,streamUrl:null,previewUrl:null,status:'pending',needsHydration:true}))})
      if(result.error)throw result.error
      setPlaylists(previous=>previous.map(item=>item.id===playlist.id?{...item,visibility:'public'}:item))
      await navigator.clipboard.writeText(window.location.origin+'/playlist/'+encodeURIComponent(playlist.id))
      showToast('Playlist link copied')
    } catch(error){showToast(error.message || 'Playlist could not be shared','lock')}
  }
  function openPlaylist(playlist) {
    if (requireAuth({ type: 'library' }, 'Log in to open your playlists.')) return
    setActivePlaylistId(playlist.id)
    navigateView('library')
  }

  function playPlaylist(playlist) {
    if (requireAuth(
      { type: 'playPlaylist', playlist },
      'Log in to play your saved playlists.',
    )) return
    if (!playlist?.trackIds?.length) {
      showToast('This playlist is still empty.', 'lock')
      return
    }
    playlist.trackIds.forEach((id) => {
      if (library[id]) rememberPlaylistTrack(library[id])
    })
    playSoloQueue(playlist.trackIds, 0)
  }

  function shufflePlaylist(playlist) {
    if (requireAuth({ type: 'shufflePlaylist', playlist }, 'Log in to play your saved playlists.')) return
    if (!playlist?.trackIds?.length) {
      showToast('This playlist is still empty.', 'lock')
      return
    }
    const shuffled = [...playlist.trackIds]
    for (let index = shuffled.length - 1; index > 0; index -= 1) {
      const swap = Math.floor(Math.random() * (index + 1))
      ;[shuffled[index], shuffled[swap]] = [shuffled[swap], shuffled[index]]
    }
    playSoloQueue(shuffled, 0)
    showToast('Shuffling your playlist')
  }

  function toggleLike(trackOrId) {
    const trackId = likedTrackId(trackOrId)
    if (!trackId || trackId === 'empty') return
    const candidate = trackOrId && typeof trackOrId === 'object'
      ? trackOrId
      : library[trackId] || SEED_BY_ID[trackId] || null
    if (requireAuth({ type: 'like', trackId, track: candidate }, 'Log in to save tracks to your library.')) return
    const removing = liked.includes(trackId)
    if (!removing && candidate) {
      rememberTrack(candidate)
      recordTasteSignal('like', { track: candidate })
    }
    setLiked((previous) => (
      previous.includes(trackId)
        ? previous.filter((id) => id !== trackId)
        : [trackId, ...previous]
    ))
    showToast(removing ? 'Removed from your library' : 'Saved to your library')
  }

  async function startRoomTrack(candidate) {
    const roomId = activeRoomRef.current
    if (!roomId || !canControlRoom) { lockToast(); return }
    const room = roomsRef.current.find(item => item.id === roomId)
    if (room) return playSearchTrack(candidate, null, room)
  }

  function openSearchExperience() {
    document.getElementById('canonical-search-input')?.focus()
    const targetRoom = activeRoomRef.current
    const room = targetRoom ? roomsRef.current.find((candidate) => candidate.id === targetRoom) : null
    searchTargetRef.current = {
      mode: targetRoom ? 'room' : 'solo',
      roomId: targetRoom || null,
    }
    searchRoomRef.current = null
    setSearchContext({
      mode: targetRoom ? 'room' : 'solo',
      roomId: targetRoom || null,
      roomName: room?.name || '',
    })
    setSearchOpen(true)
  }

  function closeSearchExperience() {
    searchRoomRef.current = null
    setSearchOpen(false)
  }


  useEffect(() => {
    let cancelled = false
    if (!currentUser || !track?.title || !track?.artist || track.id === 'empty') {
      setLyrics({ status: 'idle' })
      return undefined
    }
    setLyrics({ status: 'loading' })
    fetchLyrics(track)
      .then((data) => {
        if (cancelled) return
        setLyrics(data ? { status: 'ready', ...data } : { status: 'none' })
      })
      .catch(() => {
        if (!cancelled) setLyrics({ status: 'error' })
      })
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lyricsKey, track?.title, track?.artist, lyricsRefresh, currentUser])

  useEffect(() => {
    if (!translateOn) {
      setTranslating(false)
      return undefined
    }
    if (lyrics.status !== 'ready' || !['synced', 'plain'].includes(lyrics.type) || !lyrics.lines?.length) return undefined
    if (lyrics.translatable === false || lyrics.language === 'en' || lyrics.language === 'hi') {
      setTranslating(false)
      return undefined
    }
    if (lyrics.lines.every((line) => line.enText || !(line.sourceText || line.text)?.trim())) return undefined
    const curated = CURATED_TRANSLATIONS[track?.id] || []
    if (curated.length) {
      setLyrics((previous) => ({
        ...previous,
        lines: previous.lines.map((line, index) => (
          curated[index] && !line.enText ? { ...line, enText: curated[index] } : line
        )),
      }))
    }
    let cancelled = false
    setTranslating(true)
    const publish = (next) => {
      if (cancelled) return
      setLyrics((previous) => (
        previous.status === 'ready' && ['synced', 'plain'].includes(previous.type)
          ? { ...previous, lines: next }
          : previous
      ))
    }
    translateLines(lyrics.lines, track, publish)
      .then(publish)
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setTranslating(false)
      })
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [translateOn, lyricsKey, lyrics.status, lyrics.type, lyricsRefresh])

  const {
    getPlaybackTime,
    updatePlaybackProgress,
    cycleRepeatMode,
    toggleShuffleMode,
    shuffleSoloQueue,
    reorderSoloQueue,
    removeSoloQueueTrack,
    clearSoloQueue,
    toggleQueuePanel,
    captureSoloSnapshot,
    leaveRoomPlayback,
    beginPlayback,
    ensurePlayable,
    playIndex,
    playbackStopped,
    togglePlay,
    nextTrack,
    previousTrack,
    seekTo,
    handleVolume,
    handleEnded,
    handleAudioBuffering,
    handleAudioReady,
    handleAudioError,
    acceptJoin: seekToRoomClock,
    removeRoomQueueTrack,
    clearRoomQueue,
    importPlaylistToRoom,
    startTasteRadio,
    playSearchTrack,
    queueSearchTrack,
    playSoloQueue,
    playSoloTrack,
    prefetchTrack,
    queueSoloTrack,
    findFullVersion,
    handleTimeUpdate,
    handleLoadedMetadata,
    sleepTimer, setSleepTimer,
  } = usePlaybackEngine({
    state: {
      setIsPlaying,
      setBuffering,
      setLibrary,
      setJoinPill,
      setSoloQueue,
      setSoloPlayOrder,
      setSettings,
      soloQueue,
      setCurrentByRoom,
      setDuration,
      setQueueOpen,
      setChatOpen,
      setFullPlayer,
      loungeOpen,
      currentByRoom,
      setActiveRoomId,
      library,
      isPlaying,
      duration,
      setSeekSignal,
      setVolume,
      setMuted,
      settings,
      setCrossfadeGain,
      setStreamRecovering,
      setRecoverySignal,
      joinPill,
      activeRoomId,
      setRooms,
      currentUserId,
      setPendingPlayId,
      setView,
      muted,
      volume,
      crossfadeGain,
      recoverySignal,
      seekSignal,
      speaking,
      voiceNotePlaying,
      loungeVoicePlaying,
    },
    refs: {
      loadedUrlRef,
      playAttemptIdRef,
      hasInteractedRef,
      activeRoomRef,
      advanceCheckRef,
      resumeAttemptRef,
      isPlayingRef,
      progressRef,
      audioRef, youtubeRef, youtubeHostRef,
      sleepPausedRef,
      shuffleSeedRef,
      soloPlayOrderRef,
      soloQueueRef,
      soloSnapshotRef,
      soloResumeRef,
      pendingSeekRef,
      searchRoomRef,
      searchTargetRef,
      viewRef,
      libraryRef,
      queueIdsRef,
      currentIndexRef,
      lastPauseAtRef,
      stallTimerRef,
      recoveryRef,
      roomQueueRef,
      roomsRef,
      roomClockRef,
      playRequestRef,
      previousShuffleRef,
      handleEndedRef,
    },
    model: {
      track,
      shuffleEnabled,
      inRoom,
      repeatMode,
      soloPlaybackIds,
      currentIndex,
      canControl,
      queueIds,
      queue,
      roomPlaybackActive,
      canControlRoom,
      activeRoom,
      currentUser,
      remoteSpeaking,
      autoplay: settings.autoplay !== false,
    },
    actions: {
      showToast,
      closeLounge,
      stopMic,
      setRoomClock: (...args) => setRoomClock(...args),
      announce: (...args) => announce(...args),
      addRecent,
      recordTasteSignal,
      lockToast,
      requireAuth,
      openAuth,
      roomClockTime: (...args) => roomClockTime(...args),
      advanceRoomClock: (...args) => advanceRoomClock(...args),
      broadcastRoom: (...args) => broadcastRoom(...args),
      syncRoomClockFromPlayback: (...args) => syncRoomClockFromPlayback(...args),
      rememberTrack,
      closeSearchExperience,
      suspendRoomPlayback: (...args) => suspendRoomPlayback(...args),
      autoplayTracks: (...args) => autoplayTracks(...args),
    },
  })

  const { cleanupAllRemoteVoice, markRemoteVoice, pushRemoteAudioChunk, stopRemoteAudio } = createRemoteVoice({
    remoteAudioQueueRef, remoteVoiceTimersRef, activeRoomRef, tabIdRef, currentUserRef, setRemoteVoice
  })

  useEffect(() => {
    cleanupAllRemoteVoice()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeRoomId])

  const cloud=useCloudBackend({currentUser,settings,
    applyPreferences:patch=>saveUserSettings(patch,{silent:true}),liked:likedSet,playlists,tasteProfile,library,recent,isPlaying,track,activeRoom,roomPlaybackActive,showToast,
    legacyMigration:()=>{
      if(!isSupabaseConfigured() || currentUser?.cloud)return null
      const id = readLegacyUserId()
      if(!id||accounts[id]?.cloud)return null
      const likes=readUserValue(LIKES_KEY,id,[])
      return {likes:likes.map(item=>typeof item==='string'?(library[item]||{id:item}):item).filter(Boolean),playlists:readUserValue(PLAYLISTS_KEY,id,[]),taste:loadTasteProfile(id),library}
    },
    onPasswordRecovery:()=>{setAuthMode('recovery');setAuthReason('Choose a new password for your account.');setAuthOpen(true)},
    clearLocalIdentity:()=>{setCurrentUserId(null);setRooms(previous=>previous.filter(room=>room.cloud))},onSignedOut:localSignOut,
    onHydrate:(user,data)=>{
      const p=data.profile,privacy=p.privacy_settings||{},preset=randomAvatarPreset(p.username||user.id)
      const account=accountDisplay({id:user.id,handle:p.username,name:p.display_name,email:user.email,bio:privacy.bio||'',avatarId:privacy.avatarId,av1:privacy.av1||preset.av1,av2:privacy.av2||preset.av2,showActivity:privacy.showActivity!==false,allowInvites:privacy.allowInvites!==false,cloud:true})
      setAccounts(previous=>({...previous,[user.id]:account}))
      const tracks=[...(p.activity_status?.rotation||[]),...(p.liked_tracks||[]),...data.playlists.flatMap(list=>list.tracks||[])]
      tracks.filter(item=>item?.title).forEach(rememberTrack)
      writeUserValue(LIKES_KEY,user.id,p.liked_tracks||[])
      writeUserValue(TASTE_PROFILE_KEY,user.id,p.taste_profile||{})
      writeUserValue(RECENT_KEY,user.id,p.activity_status?.recent||[])
      writeUserValue(PLAYLISTS_KEY,user.id,data.playlists.map(list=>({...list,trackIds:(list.tracks||[]).map(t=>t.id)})))
      finishAuth(user.id,true,user.user_metadata?.listening)
      // PostgreSQL hydration must not depend on a successful local cache write.
      setLiked(likedIdsFrom(p.liked_tracks||[]));setTasteProfile(previous => ({...normalizeTasteProfile(p.taste_profile), sessionMomentum: previous.sessionMomentum || []}));setRecent(p.activity_status?.recent||[])
      setPlaylists(data.playlists.map(list=>({...list,trackIds:(list.tracks||[]).map(t=>t.id)})))
      setRooms([]);setMessages({});setLoungeMessages([])
    },
    onRemoteLibrary:data=>{
      const p=data.profile;[...(p.activity_status?.rotation||[]),...(p.liked_tracks||[]),...data.playlists.flatMap(list=>list.tracks||[])].forEach(rememberCloudTrack)
      setRecent(p.activity_status?.recent||[])
      setLiked(likedIdsFrom(p.liked_tracks||[]));setTasteProfile(previous => ({...normalizeTasteProfile(p.taste_profile), sessionMomentum: previous.sessionMomentum || []}));setPlaylists(data.playlists.map(list=>({...list,trackIds:(list.tracks||[]).map(t=>t.id)})))
      setAccounts(previous=>({...previous,[p.id]:{...previous[p.id],handle:p.username,name:p.display_name,showActivity:p.privacy_settings?.showActivity!==false,allowInvites:p.privacy_settings?.allowInvites!==false}}))
    },
    updatePublicAccount:patch=>setAccounts(previous=>({...previous,[currentUserId]:{...previous[currentUserId],handle:patch.handle,name:patch.name||displayNameFromHandle(patch.handle),bio:patch.bio??previous[currentUserId]?.bio,avatarId:patch.avatarId??previous[currentUserId]?.avatarId,av1:patch.avatar?.av1||previous[currentUserId]?.av1,av2:patch.avatar?.av2||previous[currentUserId]?.av2,showActivity:patch.showActivity,allowInvites:patch.allowInvites}})),
  })
  function rememberCloudTrack(track){const previous=libraryRef.current[track?.id];const incoming=previous?.streamUrl?{...track,streamUrl:previous.streamUrl,status:previous.status,quality:previous.quality}:track;if(incoming?.title&&cloudFingerprint(sanitizeTrack(incoming))!==cloudFingerprint(sanitizeTrack(previous||{})))rememberTrack(incoming)}
  const [publicProfiles,setPublicProfiles] = useState({})
  function handleCloudEvent(data){
    if(data.type==='cloud-rooms'){
      const incoming=data.rooms.map(roomFromCloud).map(room=>{const previous=roomsRef.current.find(item=>item.id===room.id);return previous&&compareCommands({room}, {room:previous})<0?previous:room}),pending=new Set(data.pending),ids=new Set(incoming.map(r=>r.id))
      const active=incoming.find(r=>r.id===activeRoomRef.current)
      if(activeRoomRef.current&&!pending.has(activeRoomRef.current)&&(!active||!active.members.includes(currentUserId))){activeRoomRef.current=null;setActiveRoomId(null);setView('home');setIsPlaying(false);audioRef.current?.pause();showToast('Room access changed — returned to your player')}
      setRooms(previous=>{const next=[...incoming,...previous.filter(r=>pending.has(r.id)&&!ids.has(r.id))];return cloudFingerprint(next)===cloudFingerprint(previous)?previous:next})
      return true
    }
    if(data.type==='cloud-history'){
      const pending=new Set([...data.pending,...unsettled.current]),lounge=[],grouped={}
      for(const row of data.rows){const message=messageFromCloud(row);if(row.context_type==='lounge'){if(isFreshLoungeMessage(message))lounge.push(message)}else(grouped[row.context_id] ||= []).push(message)}
      const combine=(saved,old)=>[...saved,...old.filter(m=>pending.has(m.id)&&!saved.some(item=>item.id===m.id))]
      setLoungeMessages(previous=>{const next=combine(lounge,previous);return cloudFingerprint(next)===cloudFingerprint(previous)?previous:next})
      setMessages(previous=>{const next={};for(const key of new Set([...Object.keys(grouped),...Object.keys(previous)]))next[key]=combine(grouped[key]||[],previous[key]||[]);return cloudFingerprint(next)===cloudFingerprint(previous)?previous:next})
      return true
    }
    if(data.type==='cloud-own'){cloud.handleOwn(data);return true}
    if(data.type==='cloud-tracks'){data.tracks.filter(t=>t.title).forEach(rememberCloudTrack);return true}
    if(data.type==='cloud-directory'){
      const entries={}, directory={}
      for(const profile of data.profiles||[]){
        if(profile.id!==currentUserId)entries[profile.id]=accountDisplay({id:profile.id,handle:profile.username,name:profile.display_name,showActivity:profile.privacy_settings?.showActivity!==false,allowInvites:profile.privacy_settings?.allowInvites!==false,cloud:true})
        if(profile.id!==currentUserId){
          // A public snapshot must never replace a listener's private library on this device.
          const sharing = profile.privacy_settings?.showActivity !== false
          const rotation = sharing ? profile.activity_status?.rotation || [] : []
          const lists = (data.playlists || []).filter(p=>p.owner_id===profile.id && p.visibility==='public')
          directory[profile.id] = {sharing,rotation,playlists:lists}
          rotation.forEach(rememberCloudTrack)
          lists.flatMap(p=>p.tracks||[]).forEach(rememberCloudTrack)
        }
      }
      setPublicProfiles(directory)
      setAccounts(previous=>{const next={...previous};for(const [id,entry]of Object.entries(entries))next[id]={...previous[id],...entry,online:previous[id]?.online};return JSON.stringify(next)===JSON.stringify(previous)?previous:next})
      return true
    }
    if(data.type==='cloud-presence'){
      const online=new Set(data.people.map(p=>p.userId))
      setAccounts(previous=>{let changed=false;const next=Object.fromEntries(Object.entries(previous).map(([id,p])=>{if(p.cloud&&p.online!==online.has(id)){changed=true;return[id,{...p,online:online.has(id)}]}return[id,p]}));return changed?next:previous})
      return true
    }
    return false
  }
  const cloudEventRef=useRef(handleCloudEvent);cloudEventRef.current=handleCloudEvent
  const social = useSocialFeatures({ publicProfiles, chatOpen:readingChat, messages:activeRoom ? messages[activeRoom.id] || [] : [], currentUser, tasteProfile, library, playlists, recent, liked: likedSet, members:memberIndex, rooms, activeRoom, roomPlaybackActive, isPlaying, track,
    channelRef, tabIdRef, roomsRef, activeRoomRef, roomClockRef, roomQueueRef, setRooms, setMessages, setPlaylists, setLoungeMessages,
    rememberTrack, toggleLike, queueSoloTrack, playSearchTrack: (candidate, context) => { searchTargetRef.current = { mode: 'solo', roomId: null }; return playSearchTrack(candidate, context) }, playPlaylist, joinRoom, inviteLoungeUser, showToast, upsertLoungeMessage, openUserChannel,
    getPlaybackTime: (...args)=>getPlaybackTime(...args), roomClockTime: (...args)=>roomClockTime(...args),
    roomSnapshot: (...args)=>roomSnapshot(...args), applyRemoteState: (...args)=>applyRemoteState(...args),
  })
  const socialRef = useRef(social); socialRef.current = social
  const {
    broadcastRoom,
    requestRoomSync,
    scheduleRoomSync,
    setRoomClock,
    roomClockTime,
    syncRoomClockFromPlayback,
    suspendRoomPlayback,
    resumeRoomOnEntry,
    advanceRoomClock,
    roomSnapshot,
    announce,
    applyRemoteState,
  } = useRoomSync({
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
      showActivity:currentUser?.showActivity!==false,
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
      audioRef, youtubeRef, youtubeHostRef,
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
      handleCloudEvent: data => cloudEventRef.current(data),
      handleSocialEvent: data => socialRef.current.handleEvent(data),
      acceptRoomInvite: id => resolveInvite(id, true),
      getPlaybackTime: (...args) => getPlaybackTime(...args),
      updatePlaybackProgress: (...args) => updatePlaybackProgress(...args),
      ensurePlayable: (...args) => ensurePlayable(...args),
      beginPlayback: (...args) => beginPlayback(...args),
      showToast,
      notifyRoleRequest:(roomId,request)=>{ const room=roomsRef.current.find(item=>item.id===roomId);if(room?.roles?.[currentUserId]==='admin') showToast({title:'@'+(memberIndexRef.current[request.userId]?.handle || 'listener')+' wants DJ controls',subtitle:room.name,category:'room',actions:[{label:'✓ Make DJ',onClick:()=>roleRequestRef.current(request.id,true)},{label:'✕ Dismiss',onClick:()=>roleRequestRef.current(request.id,false)}]}) },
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
  })

  const cacheInfo = useMemo(() => {
    if (!settingsOpen) return null
    let bytes = 0
    const keys = [
      STREAM_CACHE_KEY,
      LIBRARY_CACHE_KEY,
      LYRIC_CACHE_KEY,
      TRANSLATION_CACHE_KEY,
      USERS_KEY,
      ROOMS_KEY,
      MESSAGES_KEY,
      PLAYLISTS_KEY,
      RECENT_KEY,
      SETTINGS_KEY,
    ]
    keys.forEach((key) => {
      try {
        bytes += (localStorage.getItem(key) || '').length * 2
      } catch {
        /* ignore */
      }
    })
    const streams = readStorage(STREAM_CACHE_KEY, {})
    return {
      size: formatBytes(bytes),
      streams: Object.keys(streams?.streams || {}).length,
      history: Math.max(0, recent.length),
    }
  }, [cacheRevision, settingsOpen, recent.length])

  function saveUserSettings(next, options = {}) {
    const merged = { ...settings, ...next }
    if (currentUserId) writeUserValue(SETTINGS_KEY, currentUserId, merged)
    setSettings(merged)
    setPreferredStreamQuality(merged.quality || 'auto')
    if (next.defaultVolume !== undefined) {
      const level = Math.max(0, Math.min(1, Number(next.defaultVolume)))
      setVolume(level)
      setMuted(level === 0)
    }
    if (next.autoTranslate !== undefined) setTranslateOn(Boolean(next.autoTranslate))
    if (!options.silent) showToast('Listening preferences saved')
    return merged
  }

  function toggleTranslation() {
    const next = !translateOn
    setTranslateOn(next)
    setSettings((previous) => ({ ...previous, autoTranslate: next }))
  }

  function clearAllCaches() {
    const cleared = clearPlaybackCaches()
    clearPreloadSession()
    setCacheRevision((value) => value + 1)
    setLyrics({ status: 'idle' })
    setLyricsRefresh((value) => value + 1)
    showToast(cleared ? 'Stream, lyric, and translation caches cleared' : 'Some saved cache entries could not be cleared')
  }

  function clearHistory() {
    setRecent([])
    writeUserValue(RECENT_KEY, currentUserId || 'guest', [])
    setCacheRevision((value) => value + 1)
    showToast('Listening history cleared')
  }

  const micRequestRef = useRef(0)
  useEffect(() => () => stopMic(), [activeRoomId])

  async function toggleMic() {
    if (micOn) {
      stopMic()
      return
    }
    if (requireAuth(null, 'Log in to join room voice.')) return
    if (!activeRoom?.members?.includes(currentUserId)) { showToast('Join the room before joining voice.'); return }
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      showToast('Microphone unavailable — voice was not joined. Retry Join Voice.')
      return
    }
    const request = ++micRequestRef.current
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      })
      if(request !== micRequestRef.current) { stream.getTracks().forEach(track=>track.stop()); return }
      micRef.current.stream = stream
      const AudioCtx = window.AudioContext || window.webkitAudioContext
      const context = new AudioCtx()
      await context.resume()
      if(request !== micRequestRef.current) { context.close(); stream.getTracks().forEach(track=>track.stop()); return }
      const analyser = context.createAnalyser()
      analyser.fftSize = 512
      analyser.smoothingTimeConstant = 0.72
      const source = context.createMediaStreamSource(stream)
      source.connect(analyser)
      micRef.current.stream = stream
      micRef.current.ctx = context
      micRef.current.analyser = analyser
      micRef.current.loudAt = 0
      micRef.current.quietAt = performance.now()
      const data = new Uint8Array(analyser.fftSize)
      let lastPaint = 0
      let speakingSince = 0
      const loop = () => {
        if (!micRef.current.analyser) return
        if (stream.getAudioTracks().every(track => !track.enabled)) { setSpeaking(false); setMicLevel(0); micRef.current.raf = requestAnimationFrame(loop); return }
        analyser.getByteTimeDomainData(data)
        let sum = 0
        for (let index = 0; index < data.length; index += 1) {
          const offset = (data[index] - 128) / 128
          sum += offset * offset
        }
        const rms = Math.sqrt(sum / data.length)
        micRef.current.speaking = rms * 7 > .075
        const level = Math.min(1, rms * 7)
        const now = performance.now()
        if (now - lastPaint > 90) {
          setMicLevel(level)
          lastPaint = now
        }
        if (level > 0.075) {
          micRef.current.loudAt = now
          if (!speakingSince) speakingSince = now
          if (now - speakingSince > 170) setSpeaking(true)
        } else if (now - micRef.current.loudAt > 520) {
          speakingSince = 0
          setSpeaking(false)
        }
        micRef.current.raf = requestAnimationFrame(loop)
      }
      micRef.current.raf = requestAnimationFrame(loop)
      if (activeRoomId && currentUserId) {
        try {
          const candidates = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4']
          const mimeType = candidates.find((type) => MediaRecorder.isTypeSupported?.(type))
          const recorder = new MediaRecorder(stream, mimeType ? { mimeType, audioBitsPerSecond: 24000 } : undefined)
          micRef.current.recorder = recorder
          micRef.current.mimeType = recorder.mimeType || mimeType || 'audio/webm'
          channelRef.current?.postMessage({
            type: 'voice-live-start',
            roomId: activeRoomId,
            userId: currentUserId,
            mimeType: micRef.current.mimeType,
            sender: tabIdRef.current,
          })
          recorder.ondataavailable = async (event) => {
            if (!event.data?.size || request !== micRequestRef.current) return
            try {
              const chunk = await event.data.arrayBuffer()
              if(request !== micRequestRef.current) return
              channelRef.current?.postMessage({
                type: 'voice-chunk',
                roomId: activeRoomId,
                userId: currentUserId,
                mimeType: micRef.current.mimeType,
                chunk, speaking: Boolean(micRef.current.speaking),
                sender: tabIdRef.current,
              })
            } catch {
              /* skip a dropped chunk */
            }
          }
          recorder.onerror = () => { stopMic(); showToast('Live voice interrupted — Retry Join Voice.') }
          recorder.start(250)
        } catch {
          throw new Error('Live voice recording unavailable')
        }
      }
      setMicMuted(false)
      setMicOn(true)
      showToast(activeRoom?.private ? 'Mic is live in the room — music ducks when you speak' : 'Mic is live — music ducks when you speak')
    } catch {
      stopMic()
      showToast('Microphone blocked or voice unavailable — voice was not joined. Retry Join Voice.')
    }
  }

  function toggleMicMute() {
    const muted = !micMuted
    micRef.current.stream?.getAudioTracks().forEach(track => { track.enabled = !muted })
    setMicMuted(muted)
    if (muted) { setSpeaking(false); setMicLevel(0) }
  }

  function stopMic() {
    micRequestRef.current += 1
    if (micRef.current.raf) cancelAnimationFrame(micRef.current.raf)
    if (micRef.current.recorder && micRef.current.recorder.state !== 'inactive') {
      try { micRef.current.recorder.stop() } catch { /* already stopped */ }
    }
    if (activeRoomId && currentUserId) {
      channelRef.current?.postMessage({
        type: 'voice-live-stop',
        roomId: activeRoomId,
        userId: currentUserId,
        sender: tabIdRef.current,
      })
    }
    micRef.current.stream?.getTracks().forEach((streamTrack) => streamTrack.stop())
    micRef.current.ctx?.close()
    micRef.current = { stream: null, ctx: null, analyser: null, raf: null, loudAt: 0, quietAt: 0, recorder: null, mimeType: '' }
    setMicMuted(false)
    setMicOn(false)
    setMicLevel(0)
    if (!duckTest) setSpeaking(false)
  }

  function openAuth(mode = 'signin', reason = '', notice = '') {
    pendingAuthActionRef.current = null
    setAuthMode(mode === 'signup' ? 'signup' : 'signin')
    setAuthReason(reason)
    setAuthNotice(notice)
    setAuthOpen(true)
  }

  function requireAuth(action, reason = 'Log in to continue.', mode = 'signin', notice = '') {
    if (currentUser) return false
    pendingAuthActionRef.current = action || null
    setAuthMode(mode === 'signup' ? 'signup' : 'signin')
    setAuthReason(reason)
    setAuthNotice(notice)
    setAuthOpen(true)
    return true
  }

  function executeAuthIntent(action) {
    if (!action || !currentUser) return
    if (action.type === 'playSolo') {
      if (action.track) playSoloTrack(action.track)
      return
    }
    if (action.type === 'queueSolo') {
      if (action.track) queueSoloTrack(action.track)
      return
    }
    if (action.type === 'playPlaylist') {
      if (action.playlist) playPlaylist(action.playlist)
      return
    }
    if (action.type === 'shufflePlaylist') {
      if (action.playlist) shufflePlaylist(action.playlist)
      return
    }
    if (action.type === 'togglePlay') {
      togglePlay()
      return
    }
    if (action.type === 'next') {
      nextTrack()
      return
    }
    if (action.type === 'previous') {
      previousTrack()
      return
    }
    if (action.type === 'like') {
      toggleLike(action.track || action.trackId)
      return
    }
    if (action.type === 'createRoom') {
      setRoomEditor('create')
      return
    }
    if (action.type === 'joinRoom') {
      const target = rooms.find((room) => room.id === action.roomId)
      if (target) joinRoom(target)
      else if (action.roomCode) {
        setPendingRoomCode(action.roomCode)
        setJoinRoomOpen(true)
      }
      return
    }
    if (action.type === 'joinCode') {
      setJoinRoomOpen(true)
      return
    }
    if (action.type === 'library') {
      setView('library')
      return
    }
    if (action.type === 'settings') {
      setSettingsOpen(true)
      return
    }
    if (action.type === 'createPlaylist') {
      openCreatePlaylist(action.track || null)
      return
    }
    if (action.type === 'addToPlaylist') {
      if (action.track) {
        rememberTrack(action.track)
        setAddTrack(action.track)
      }
    }
  }

  function navigateView(nextView) {
    if (nextView === 'library' && requireAuth(
      { type: 'library' },
      'Log in to open your library and saved playlists.',
    )) return
    if (activeRoomRef.current && nextView === 'home' && viewRef.current !== 'home') { requestLeaveRoom(); return }
    if (nextView === 'room' && activeRoomRef.current) {
      if (viewRef.current !== 'room') resumeRoomOnEntry(activeRoomRef.current)
      setFullPlayer(false)
      setArtistProfile(null)
      setUserProfile(null)
      const room = roomsRef.current.find((item) => item.id === activeRoomRef.current)
      writeRoute(room?.code ? `/room/${encodeURIComponent(room.code)}` : '/rooms')
      return
    }
    if (nextView === 'home') {
      setJoinPill(null)
      setActivePlaylistId(null)
      setView('home')
    } else {
      setView(nextView)
    }
    setArtistProfile(null)
    setUserProfile(null)
    viewRef.current = nextView
    if (nextView === 'home') writeRoute('/')
    else if (nextView === 'rooms') writeRoute('/rooms')
    else if (nextView === 'library') writeRoute('/library')
    if (typeof window !== 'undefined' && window.innerWidth <= 1050) setChatOpen(false)
  }

  function openCatalogPlaylist(id) {
    const path='/playlist/'+encodeURIComponent(id);writeRoute(path);applyRoute(parseRoute(path))
  }
  function openCatalogAlbum(album) {
    const path='/album/'+artistSlug(album.name || album.title || 'album')+'?id='+encodeURIComponent(album.browseId || '')
    writeRoute(path)
    applyRoute(parseRoute(new URL(path,window.location.origin).pathname,new URL(path,window.location.origin).search))
  }
  function openArtistProfile(input, options = {}) {
    const name = typeof input === 'string' ? input : safeText(input?.name || input?.artist)
    const browseId = safeText(typeof input === 'object' ? input?.browseId : options.browseId)
    if (!name && !browseId) return
    const profile = {
      slug: artistSlug(name || browseId),
      name: name || slugToArtistName(artistSlug(browseId)),
      browseId,
    }
    setArtistProfile(profile)
    setUserProfile(null)
    setSearchOpen(false)
    setFullPlayer(false)
    setLoungeOpen(false)
    setChatOpen(false)
    setQueueOpen(false)
    setView('artist')
    viewRef.current = 'artist'
    writeRoute(artistPath(profile, browseId))
    if (typeof window !== 'undefined' && window.innerWidth <= 1050) setSidebarOpen(false)
  }

  function openUserChannel(input) {
    const handle = normalizeHandle(typeof input === 'string' ? input : input?.handle || input?.name)
    if (!handle) return
    setUserProfile({ handle })
    setArtistProfile(null)
    setSearchOpen(false)
    setFullPlayer(false)
    setLoungeOpen(false)
    setChatOpen(false)
    setQueueOpen(false)
    setView('user')
    viewRef.current = 'user'
    writeRoute(userPath(handle))
    if (typeof window !== 'undefined' && window.innerWidth <= 1050) setSidebarOpen(false)
  }

  function profileBack() {
    if (typeof window === 'undefined') return
    const index = Number(window.history.state?.[ROUTE_KEY]?.index) || 0
    if (index > 0) {
      window.history.back()
      return
    }
    setArtistProfile(null)
    setUserProfile(null)
    setJoinPill(null)
    setActivePlaylistId(null)
    setView('home')
    viewRef.current = 'home'
    writeRoute('/', { replace: true })
  }

  function openProfile() {
    if (requireAuth({ type: 'settings' }, 'Log in to manage your profile and listening settings.')) return
    setSettingsOpen(true)
  }

  function requestCreateRoom() {
    if (requireAuth({ type: 'createRoom' }, 'Sign up to host a room and invite friends.', 'signup')) return
    setRoomEditor('create')
  }

  function requestJoinCode() {
    if (requireAuth({ type: 'joinCode' }, 'Log in to join a room with a code.')) return
    setJoinRoomOpen(true)
  }

  function requestAddToPlaylist(candidate) {
    if (!candidate) return
    if (requireAuth({ type: 'addToPlaylist', track: candidate }, 'Log in to save tracks to playlists.')) return
    rememberTrack(candidate)
    setAddTrack(candidate)
    setSearchOpen(false)
  }

  function refreshDailyFeed() {
    setDailyRefresh((value) => value + 1)
  }

  function requestEditRoom(target) {
    if (requireAuth({ type: 'settings' }, 'Log in to manage room settings.')) return
    if (target?.id && activeRoomRef.current !== target.id) {
      const room = roomsRef.current.find((item) => item.id === target.id)
      if (room) joinRoom(room)
    }
    setRoomEditor('edit')
  }

  const healArtwork = useCallback((trackId, cover) => {
    const safeCover = normalizeArtworkUrl(cover)
    if (!trackId || !safeCover) return
    persistTrackArtwork(trackId, safeCover)
    setLibrary((previous) => (
      previous[trackId] ? { ...previous, [trackId]: { ...previous[trackId], cover: safeCover } } : previous
    ))
    setDailyFeed((previous) => {
      const updateUser = (user) => ({
        ...user,
        madeForYou: replaceTrackArtwork(user?.madeForYou, trackId, safeCover),
        basedOnRecent: replaceTrackArtwork(user?.basedOnRecent, trackId, safeCover),
      })
      return {
        ...previous,
        trending: replaceTrackArtwork(previous.trending, trackId, safeCover),
        users: Object.fromEntries(Object.entries(previous.users || {}).map(([id, user]) => [id, updateUser(user)])),
      }
    })
  }, [])

  const artworkContextValue = useMemo(() => ({
    heal: healArtwork,
    fallback: fetchArtworkFallback,
  }), [healArtwork])

  const searchDailyUser = dailyFeed?.users?.[currentUserId || 'guest'] || {}

  const searchSuggestions = buildTasteSuggestions(tasteProfile, searchDailyUser, dailyFeed?.trending)

  const searchTasteTracks = (searchDailyUser.madeForYou?.length ? searchDailyUser.madeForYou : dailyFeed?.trending) || []

  const recentSearches = tasteProfile.searches.map((entry) => entry.query).filter(Boolean)

  const rootStyle = playbackPalette

  useOverlayHistory([
    { id: 'full-player', open: Boolean(fullPlayer), onClose: () => { setFullPlayer(false) } },
    { id: 'queue', open: Boolean(shellQueueOpen), onClose: () => { setQueueOpen(false) } },
    { id: 'lounge', open: Boolean(loungeOpen), onClose: () => { closeLounge() } },
    { id: 'chat', open: Boolean(shellChatOpen), onClose: () => { setChatOpen(false) } },
    { id: 'search', open: Boolean(searchOpen), onClose: () => { closeSearchExperience() } },
    { id: 'settings', open: Boolean(settingsOpen), onClose: () => { setSettingsOpen(false) } },
    { id: 'members', open: Boolean(membersOpen), onClose: () => { setMembersOpen(false) } },
    { id: 'room-editor', open: Boolean(roomEditor), onClose: () => { setRoomEditor(null) } },
    { id: 'join-room', open: Boolean(joinRoomOpen), onClose: () => { setJoinRoomOpen(false) } },
    { id: 'passcode', open: Boolean(passcodeRoomId), onClose: () => { setPasscodeRoomId(null) } },
    { id: 'auth', open: Boolean(authOpen), onClose: () => { setAuthOpen(false) } },
    { id: 'playlist', open: Boolean(playlistDialog), onClose: () => { setPlaylistDialog(null); setPendingPlaylistTrack(null) } },
    { id: 'add-playlist', open: Boolean(addTrack), onClose: () => { setAddTrack(null) } },
  ])

  return useStableActions({
    dynamicCatalogTracks,
    micMuted, toggleMicMute, stopMic,
    social, googleSignIn:cloud.google, cloudMode:cloud.configured, resetPassword:cloud.resetPassword, completePasswordRecovery:cloud.completePasswordRecovery,
    queueFilter, setQueueFilter, sleepTimer, setSleepTimer,
    queueSoloTrack, startTasteRadio,
    startRoomTrack,
    catalogRoute, openCatalogAlbum, openCatalogPlaylist,
    artworkContextValue,
    memberIndex,
    rootStyle,
    audioRef, youtubeRef, youtubeHostRef,
    track,
    handleTimeUpdate,
    handleLoadedMetadata,
    handleAudioReady,
    handleAudioBuffering,
    handleEnded,
    handleAudioError,
    shellDrawerOpen,
    displayRoom,
    rooms,
    view,
    artistProfile,
    userProfile,
    roomPlaybackActive,
    role,
    likedSet,
    library,
    currentUser,
    playlists,
    navigateView,
    openArtistProfile,
    openUserChannel,
    profileBack,
    openSearchExperience,
    joinRoom,
    requestJoinCode,
    requestCreateRoom,
    openProfile,
    openCreatePlaylist,
    openPlaylist, sharePlaylist, sharedPlaylistId,
    leaveRoom,
    unreadRoomCounts,
    latestRoomPreview,
    loungeOpen,
    loungeUnreadCount,
    latestLoungePreview,
    openLounge,
    sidebarOpen,
    setSidebarOpen,
    joinPill,
    prefetchTrack,
    leavePrompt,
    dismissLeavePrompt: () => setLeavePrompt(null),
    requestLeaveRoom,
    confirmLeaveRoom, keepRoomInBackground,
    inRoom,
    acceptJoin() {
      seekToRoomClock()
      requestRoomSync(activeRoomId, { reconnect: true })
    },
    chatOpen,
    activeRoomUnread,
    setChatOpen,
    openAuth,
    closeLounge,
    activeRoom,
    activePlaylistId,
    recent,
    dailyFeed,
    dailyStatus,
    tasteProfile,
    refreshDailyFeed,
    playSoloTrack,
    playPlaylist,
    toggleLike,
    requestAddToPlaylist,
    setActivePlaylistId,
    addTrackToPlaylist,
    openEditPlaylist,
    deletePlaylist,
    removeTrackFromPlaylist,
    shufflePlaylist,
    importPlaylistToRoom,
    queue,
    currentIndex,
    isPlaying,
    duration,
    canControl,
    volume,
    muted,
    pendingRequest,
    requestRole,
    resolveRoleRequest,
    setMembersOpen,
    requestEditRoom,
    findFullVersion,
    lockToast,
    playbackStopped,
    togglePlay,
    nextTrack,
    previousTrack,
    seekTo,
    handleVolume,
    setMuted,
    playIndex,
    setFullPlayer,
    canControlRoom,
    removeRoomQueueTrack,
    clearRoomQueue,
    buffering,
    streamRecovering,
    toggleQueuePanel,
    cycleRepeatMode,
    toggleShuffleMode,
    repeatMode,
    shuffleEnabled,
    shellQueueOpen,
    activeTab,
    setLoungeOpen,
    setActiveTab,
    roomMessages,
    typingMemberId,
    draft,
    handleDraft,
    chatActions, sendMessage,
    sendVoiceNote,
    setVoiceNotePlaying,
    reactToMessage,
    lyrics,
    setLyricsRefresh,
    deleteMessage,
    setReplyTo,
    replyTo,
    canModerate,
    translateOn,
    translating,
    toggleTranslation,
    micOn,
    micLevel,
    remoteSpeaking,
    voiceSpeaking,
    duckTest,
    toggleMic,
    settings,
    setQueueOpen,
    reorderSoloQueue,
    removeSoloQueueTrack,
    clearSoloQueue,
    shuffleSoloQueue,
    loungeMessages,
    loungeTypingMember,
    loungeDraft,
    handleLoungeDraft,
    sendLoungeMessage,
    sendLoungeVoiceNote,
    setLoungeVoicePlaying,
    reactToLoungeMessage,
    deleteLoungeMessage,
    setLoungeReplyTo,
    loungeReplyTo,
    openRoomChat,
    inviteLoungeUser,
    loungeInvitingId,
    queueOpen,
    pendingInvite,
    resolveInvite,
    moderatorRequest,
    searchOpen,
    closeSearchExperience,
    playSearchTrack,
    queueSearchTrack,
    searchSuggestions,
    recentSearches,
    recordSearchQuery,
    removeRecentSearch,
    clearRecentSearches,
    searchTasteTracks,
    searchContext,
    pendingPlayId,
    fullPlayer,
    settingsOpen,
    cacheInfo,
    currentUserId,
    setSettingsOpen,
    saveProfile,
    saveUserSettings,
    clearAllCaches,
    clearHistory,
    signOut,
    membersOpen,
    publicUsers,
    inviteUser,
    showToast,
    kickMember,
    assignRole,
    roomEditor,
    setRoomEditor,
    updateRoom,
    deleteRoom,
    createRoom,
    joinRoomOpen,
    setJoinRoomOpen,
    joinRoomByCode,
    passcodeRoomId,
    setPasscodeRoomId,
    unlockPrivateRoom,
    authOpen,
    authMode,
    authReason,
    authNotice,
    pendingRoomCode,
    setAuthOpen,
    pendingAuthActionRef,
    setAuthReason,
    setAuthNotice,
    setAuthMode,
    signIn,
    signUp,
    playlistDialog,
    setPlaylistDialog,
    setPendingPlaylistTrack,
    submitPlaylist,
    addTrack,
    setAddTrack,
    toast,
    setToast,
    notifications, markNotificationsRead, clearNotifications,
  })

}
