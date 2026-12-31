import {LazyMotion,MotionConfig} from 'framer-motion'
import {StageScroll} from './components/shell/StageScroll'
import { useDocumentTitle } from './hooks/useDocumentTitle.js'
import { makeLazySurface } from './components/shell/LazySurface.jsx'
import { useRef, useCallback, useState, useEffect, useLayoutEffect } from 'react'
import { useEchoSyncController } from './hooks/useEchoSyncController.js'
import { SocialContext } from './components/social/SocialContext.jsx'
import { ArtworkContext } from './components/Cover'
import { MembersContext } from './components/shared/MembersContext'
import { AudioRootContainer } from './components/player/AudioRoot.jsx'
const Sidebar = makeLazySurface(() => import('./components/shell/Sidebar.jsx'), 'Sidebar', 'sidebar', () => import('./components/shell/Sidebar.jsx?retry=1'))
import { ROLE_COPY } from './components/shared/roomRoles'
import { formatTime } from './lib/time'
import { AudioLines } from 'lucide-react'
import { ActivityDialog, StageBar } from './components/shell/StageBar.jsx'
import { ErrorBoundary } from './components/shell/ErrorBoundary.jsx'
import { HomeView } from './views/HomeView'
import { searchEverything, normalizeRoomCode } from './lib/appServices.js'
const PlayerDock = makeLazySurface(() => import('./components/player/PlayerDock'), 'PlayerDock', 'dock', () => import('./components/player/PlayerDock?retry=1'))
import { PreviewEndedCard } from './components/player/PreviewEndedCard'
import { MobileMiniPlayer, MobileBottomBar } from './components/MobileBottomBar'
const QueueDrawer = makeLazySurface(() => import('./components/player/QueueDrawer'), 'QueueDrawer', 'drawer', () => import('./components/player/QueueDrawer?retry=1'))
import { InviteBanner } from './components/shell/InviteBanner.jsx'
import { ToastViewport } from './components/shell/Toast.jsx'
import { GUEST_PREVIEW_BANNER } from './hooks/usePlaybackEngine.js'

const RoomsView = makeLazySurface(() => import('./views/RoomsView'), 'RoomsView', 'view', () => import('./views/RoomsView?retry=1'))
const CatalogRouteView = makeLazySurface(()=>import('./views/CatalogRouteView.jsx'),'CatalogRouteView','view', () => import('./views/CatalogRouteView.jsx?retry=1'))
const PublicPlaylistView = makeLazySurface(()=>import('./views/PublicPlaylistView.jsx'),'PublicPlaylistView','view', () => import('./views/PublicPlaylistView.jsx?retry=1'))
const LibraryView = makeLazySurface(() => import('./views/LibraryView'), 'LibraryView', 'view', () => import('./views/LibraryView?retry=1'))
const RoomView = makeLazySurface(() => import('./views/RoomView'), 'RoomView', 'view', () => import('./views/RoomView?retry=1'))
const ChatPanel = makeLazySurface(() => import('./components/social/ChatDrawer'), 'ChatDrawer', 'drawer', () => import('./components/social/ChatDrawer?retry=1'))
const PublicLoungeDrawer = makeLazySurface(() => import('./components/social/PublicLoungeDrawer'), 'PublicLoungeDrawer', 'drawer', () => import('./components/social/PublicLoungeDrawer?retry=1'))
const ArtistProfileView = makeLazySurface(() => import('./views/ArtistProfileView'), 'ArtistProfileView', 'view', () => import('./views/ArtistProfileView?retry=1'))
const UserProfileView = makeLazySurface(() => import('./views/UserProfileView'), 'UserProfileView', 'view', () => import('./views/UserProfileView?retry=1'))
const SearchOverlay = makeLazySurface(() => import('./components/SearchOverlay'), 'SearchOverlay', 'search', () => import('./components/SearchOverlay?retry=1'))
const FullPlayer = makeLazySurface(() => import('./components/player/FullScreenPlayer'), 'FullScreenPlayer', 'modal', () => import('./components/player/FullScreenPlayer?retry=1'))
const SettingsModal = makeLazySurface(() => import('./components/modals/SettingsModal.jsx'), 'SettingsModal', 'modal', () => import('./components/modals/SettingsModal.jsx?retry=1'))
const MembersModal = makeLazySurface(() => import('./components/modals/MembersModal.jsx'), 'MembersModal', 'modal', () => import('./components/modals/MembersModal.jsx?retry=1'))
const RoomModal = makeLazySurface(() => import('./components/modals/RoomModal.jsx'), 'RoomModal', 'modal', () => import('./components/modals/RoomModal.jsx?retry=1'))
const JoinRoomModal = makeLazySurface(() => import('./components/modals/JoinRoomModal.jsx'), 'JoinRoomModal', 'modal', () => import('./components/modals/JoinRoomModal.jsx?retry=1'))
const PasscodeModal = makeLazySurface(() => import('./components/modals/PasscodeModal.jsx'), 'PasscodeModal', 'modal', () => import('./components/modals/PasscodeModal.jsx?retry=1'))
const AuthModal = makeLazySurface(() => import('./components/modals/AuthModal.jsx'), 'AuthModal', 'modal', () => import('./components/modals/AuthModal.jsx?retry=1'))
const LeaveRoomModal = makeLazySurface(() => import('./components/modals/LeaveRoomModal.jsx'), 'LeaveRoomModal', 'modal', () => import('./components/modals/LeaveRoomModal.jsx?retry=1'))
const PlaylistModal = makeLazySurface(() => import('./components/modals/PlaylistModal.jsx'), 'PlaylistModal', 'modal', () => import('./components/modals/PlaylistModal.jsx?retry=1'))
const AddToPlaylistModal = makeLazySurface(() => import('./components/modals/AddToPlaylistModal.jsx'), 'AddToPlaylistModal', 'modal', () => import('./components/modals/AddToPlaylistModal.jsx?retry=1'))

let permissionPromptStarted = false

async function requestStartupPermissions() {
  if (permissionPromptStarted || typeof window === 'undefined') return
  permissionPromptStarted = true
  try {
    const alreadyAsked = window.localStorage.getItem('echosync_mic_perm_prompted') === '1'
    if (!alreadyAsked && navigator.mediaDevices?.getUserMedia) {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      stream.getTracks().forEach((track) => track.stop())
      window.localStorage.setItem('echosync_mic_perm_prompted', '1')
    }
  } catch {
    /* permission denied or unavailable: rooms still work on demand */
  }
  try {
    if (typeof Notification !== 'undefined' && Notification.permission === 'default') {
      await Notification.requestPermission()
    }
  } catch {
    /* notifications are optional */
  }
}

const motionFeatures=()=>import('./components/shell/motionFeatures').then(module=>module.default)
export default function App() {
  useEffect(()=>{
    const preload=()=>{import('./services/youtubePlayer.js').then(module=>module.warmYouTubeApi()).catch(()=>{});SearchOverlay.preload();AuthModal.preload();RoomsView.preload();PublicLoungeDrawer.preload()}
    if(window.requestIdleCallback){const id=window.requestIdleCallback(preload,{timeout:400});return()=>window.cancelIdleCallback(id)}
    const id=setTimeout(preload,400);return()=>clearTimeout(id)
  },[])

  useEffect(() => { requestStartupPermissions() }, [])

  const [searchQuery, setSearchQuery] = useState('')
  const {
    catalogRoute, openCatalogAlbum, openCatalogPlaylist,
    dynamicCatalogTracks, social, googleSignIn, cloudMode, resetPassword, completePasswordRecovery, startRoomTrack, queueSoloTrack, startTasteRadio,
    artworkContextValue,
    memberIndex,
    rootStyle,
    audioRef, youtubeHostRef,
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
    previewCard,
    setPreviewCard,
    replayGuestPreview,
    leavePrompt, dismissLeavePrompt,
    requestLeaveRoom,
    confirmLeaveRoom, keepRoomInBackground,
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
    unreadRoomCounts,
    latestRoomPreview,
    loungeOpen,
    loungeUnreadCount,
    latestLoungePreview,
    openLounge,
    sidebarOpen,
    setSidebarOpen,
    joinPill,
    inRoom,
    acceptJoin,
    chatOpen,
    activeRoomUnread,
    setChatOpen,
    openAuth,
    closeLounge,
    activeRoom,
    activePlaylistId,
    recent,
    tasteProfile,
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
    micOn, micMuted, toggleMicMute, stopMic,
    micLevel,
    remoteSpeaking,
    voiceSpeaking,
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
    searchOpen,
    closeSearchExperience,
    playSearchTrack,
    queueSearchTrack,
    prefetchTrack,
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
  } = useEchoSyncController()

  const onRouteTitle=useDocumentTitle({track,isPlaying,view,room:displayRoom || activeRoom,artist:artistProfile,profile:userProfile,playlist:playlists.find(item=>item.id===(sharedPlaylistId || activePlaylistId)),searchQuery,searchOpen},view+':'+(artistProfile?.browseId || artistProfile?.slug || userProfile?.handle || sharedPlaylistId || activePlaylistId || ''))
  const createPlaylist = useCallback(() => openCreatePlaylist(), [openCreatePlaylist])
  useEffect(()=>{
    const viewport=window.visualViewport
    if(!viewport)return
    const resize=()=>{
      const style=document.documentElement.style
      style.setProperty('--visible-height',viewport.height+'px')
      style.setProperty('--visible-top',viewport.offsetTop+'px')
    }
    resize()
    viewport.addEventListener('resize',resize)
    viewport.addEventListener('scroll',resize)
    return ()=>{
      viewport.removeEventListener('resize',resize)
      viewport.removeEventListener('scroll',resize)
    }
  },[])
  const toggleRoomPanel = () => chatOpen && activeTab === 'chat' && !shellQueueOpen ? setChatOpen(false) : openRoomChat()
  const [activityOpen,setActivityOpen]=useState(false)
  const unread=notifications.filter(item=>item.unread).length
  const onNotifications=()=>{
    minimizeMenu()
    markNotificationsRead()
    setActivityOpen(true)
  }
  useEffect(()=>{if(activityOpen && unread) markNotificationsRead()},[activityOpen,unread,markNotificationsRead])
  const [pinned, setPinned] = useState(false)
  const [preview, setPreview] = useState(false)
  const stageScroll = useRef()
  function navigateFromRail(destination) {
    if (destination === 'home' && view === 'home') stageScroll.current?.toTop()
    navigateView(destination)
  }
  const menuTimer = useRef()
  const previewMenu = (event) => {
    if (event.pointerType !== 'mouse' || !matchMedia('(min-width:961px)').matches) return
    clearTimeout(menuTimer.current)
    setPreview(true)
  }
  const hideMenu = () => {
    clearTimeout(menuTimer.current)
    menuTimer.current = setTimeout(() => setPreview(false), 160)
  }
  const minimizeMenu = () => {
    clearTimeout(menuTimer.current)
    setPinned(false)
    setPreview(false)
    setSidebarOpen(false)
  }
  useEffect(() => {
    const desktop = matchMedia('(min-width:961px)')
    const reset = () => { setPreview(false); setPinned(false); setSidebarOpen(false) }
    desktop.addEventListener('change', reset)
    return () => { clearTimeout(menuTimer.current); desktop.removeEventListener('change', reset) }
  }, [setSidebarOpen])
  const presentTrack = (play) => (item, ...args) => {
    const result = play(item, ...args)
    if (item?.id && !inRoom) {
      if (searchOpen) closeSearchExperience()
      if (matchMedia('(max-width:960px)').matches) setFullPlayer(true)
      else FullPlayer.preload()
    }
    return result
  }
  const playSelection = presentTrack(playSoloTrack)
  // Keep the catalog memoized without capturing old queue or room commands.
  const actions = {
    onNavigate: navigateView, onBrowse: openSearchExperience, onQueue: queueSoloTrack,
    onStartRadio: presentTrack(startTasteRadio), onPlayTrack: playSelection,
    onOpenArtist: openArtistProfile, onPrefetch: prefetchTrack, onPlayPlaylist: playPlaylist,
    onLike: toggleLike, onCreatePlaylist: createPlaylist, onOpenPlaylist: openPlaylist,
    onCreateRoom: requestCreateRoom, onJoinCode: requestJoinCode,
  }
  const latestHome = useRef(actions)
  useLayoutEffect(() => { latestHome.current = actions })
  const [homeActions] = useState(() => Object.fromEntries(
    Object.keys(actions).map(key => [key, (...args) => latestHome.current[key](...args)])
  ))
  const openFullPlayer = useCallback(() => setFullPlayer(true), [setFullPlayer])
  const toggleMute = useCallback(() => setMuted(value => !value), [setMuted])
  const closeQueue = useCallback(() => setQueueOpen(false), [setQueueOpen])

  return (
    <ArtworkContext.Provider value={artworkContextValue}>
    <MembersContext.Provider value={memberIndex}>
    <SocialContext.Provider value={social}><MotionConfig reducedMotion="user"><LazyMotion features={motionFeatures}>
      <div className="app" style={rootStyle}>
        <div className="ambient" />
        <AudioRootContainer
          audioRef={audioRef} youtubeHostRef={youtubeHostRef}
          trackId={track?.id}
          onTimeUpdate={handleTimeUpdate}
          onLoadedMetadata={handleLoadedMetadata}
          onCanPlay={handleAudioReady}
          onPlaying={handleAudioReady}
          onWaiting={handleAudioBuffering}
          onStalled={handleAudioBuffering}
          onEnded={handleEnded}
          onError={handleAudioError}
        />

        <div data-pinned={pinned} className={`shell ${shellDrawerOpen ? '' : 'chat-collapsed'}`}>
          <Sidebar
            room={displayRoom}
            rooms={rooms}
            view={view}
            inRoom={roomPlaybackActive}
            role={ROLE_COPY[role]?.label || 'Listener'}
            likedCount={likedSet.filter((id) => library[id]).length}
            currentUser={currentUser}
            playlists={playlists}
            onNavigate={navigateFromRail}
            onJoinRoom={joinRoom}
            onJoinCode={requestJoinCode}
            onCreateRoom={requestCreateRoom}
            onOpenProfile={openProfile}
            onOpenChannel={openUserChannel}
            onCreatePlaylist={createPlaylist}
            onOpenPlaylist={openPlaylist}
            onEditRoom={requestEditRoom}
            onDeleteRoom={deleteRoom}
            unreadRoomCounts={unreadRoomCounts}
            latestRoomPreview={latestRoomPreview}
            loungeOpen={loungeOpen}
            unreadLoungeCount={loungeUnreadCount}
            latestLoungePreview={latestLoungePreview}
            onOpenLounge={openLounge}
            mobileOpen={sidebarOpen || pinned || preview}
            onMinimize={minimizeMenu}
            onPreview={previewMenu}
            onPreviewEnd={hideMenu}
            onMobileClose={() => setSidebarOpen(false)}
          />

          <main className="stage">
            {inRoom && view !== 'room' && <button className="room-return-bar text-btn" onClick={()=>navigateView('room')}>Return to Room · {activeRoom.name}</button>}
            {joinPill && inRoom && (
              <button className="join-live-pill" onClick={acceptJoin}>
                <span className="join-live-dot" />
                <span>
                  <small>LIVE ROOM PLAYING AT {formatTime(joinPill.time)}</small>
                  <strong>Tap to sync audio immediately</strong>
                </span>
                <AudioLines size={16} />
              </button>
            )}
            <StageBar {...{onNotifications,unread,inRoom,chatOpen}} onRoomChat={toggleRoomPanel} roomUnread={activeRoomUnread} loungeUnread={loungeUnreadCount} onNavigate={navigateFromRail}
              view={view}
              currentUser={currentUser}
              onOpenChannel={openUserChannel}
              onSearch={openSearchExperience}
              onHome={() => navigateFromRail('home')}
              onLogin={() => openAuth('signin')}
              onPreview={previewMenu} onPreviewEnd={hideMenu} onShortcut={()=>{clearTimeout(menuTimer.current);setPreview(false)}} pinned={pinned}
              onOpenSidebar={() => matchMedia('(min-width:961px)').matches ? (pinned ? minimizeMenu() : setPinned(true)) : setSidebarOpen(true)}
              loungeOpen={loungeOpen}
              onToggleLounge={() => (loungeOpen ? closeLounge() : openLounge())}
            />

            <ErrorBoundary resetKey={`${view}:${activeRoom?.id || ''}:${activePlaylistId || ''}`}>
              <StageScroll view={view} scrollRef={stageScroll}>
                {view === 'artist' && artistProfile && (
                  <ArtistProfileView onTitle={onRouteTitle}
                    profile={artistProfile}
                    library={library}
                    onOpenAlbum={openCatalogAlbum}
                    liked={likedSet}
                    onBack={profileBack}
                    onOpenArtist={openArtistProfile}
                    onPlay={playSelection}
                    onQueue={queueSoloTrack}
                    onLike={toggleLike}
                    showToast={showToast}
                  />
                )}

                {view === 'user' && userProfile && (
                  <UserProfileView onTitle={onRouteTitle}
                    profile={userProfile}
                    currentUser={currentUser}
                    members={memberIndex}
                    rooms={rooms}
                    playlists={playlists}
                    library={library}
                    liked={likedSet}
                    recentIds={recent}
                    track={track}
                    profileFor={social.profileFor}
                    onBack={profileBack}
                    onPlay={playSelection}
                    onQueue={queueSoloTrack}
                    onLike={toggleLike}
                    onJoinRoom={joinRoom}
                    onOpenSettings={() => setSettingsOpen(true)}
                    onOpenArtist={openArtistProfile}
                    onInvite={(member) => inviteLoungeUser(member?.id)}
                    showToast={showToast}
                  />
                )}

                {view === 'home' && (
                <HomeView {...homeActions}
                  dynamicCatalogTracks={dynamicCatalogTracks}
                  currentUser={currentUser}
                  library={library}
                  liked={likedSet}
                  recentIds={recent}
                  playlists={playlists}
                  tasteProfile={tasteProfile}
                />
              )}

              {view === 'rooms' && (
                <RoomsView onOpenLounge={openLounge}
                  rooms={rooms}
                  library={library}
                  currentUser={currentUser}
                  currentRoom={activeRoom}
                  onJoin={joinRoom}
                  onCreate={requestCreateRoom}
                  onJoinCode={requestJoinCode}
                  onEditRoom={requestEditRoom}
                  onDeleteRoom={deleteRoom}
                />
              )}

              {(view === 'album' || view === 'watch') && <CatalogRouteView route={catalogRoute} onPlay={playSelection} onLike={toggleLike} onQueue={queueSoloTrack} liked={likedSet} onOpenArtist={openArtistProfile}/>}
              {view === 'playlist' && <PublicPlaylistView members={memberIndex} onOpenChannel={openUserChannel} onTitle={onRouteTitle} id={sharedPlaylistId} localPlaylist={playlists.find(item=>item.id===sharedPlaylistId)} library={library} onPlay={playSelection} onLike={toggleLike} onQueue={queueSoloTrack} onOpenArtist={openArtistProfile} liked={likedSet} onSignIn={openProfile}/>}
              {view === 'library' && (
                <LibraryView
                  searchTracks={searchEverything}
                  library={library}
                  liked={likedSet}
                  recentIds={recent}
                  playlists={playlists}
                  currentUser={currentUser}
                  activePlaylistId={activePlaylistId}
                  onSelectPlaylist={setActivePlaylistId}
                  onPlay={playSelection}
                  onOpenArtist={openArtistProfile}
                  onLike={toggleLike}
                  onAddToPlaylist={requestAddToPlaylist}
                  onAddToActivePlaylist={(candidate) => {
                    if (!activePlaylistId) return
                    addTrackToPlaylist(activePlaylistId, candidate)
                  }}
                  onSearch={openSearchExperience}
                  onCreatePlaylist={createPlaylist}
                  onPlayPlaylist={playPlaylist}
                  onRenamePlaylist={openEditPlaylist}
                  onDeletePlaylist={deletePlaylist}
                  onRemoveFromPlaylist={removeTrackFromPlaylist}
                  onShufflePlaylist={shufflePlaylist}
                  onSharePlaylist={sharePlaylist}
                  onOpenPlaylist={openPlaylist}
                  onImportPlaylist={importPlaylistToRoom}
                />
              )}

              {view === 'room' && activeRoom && (
                <RoomView onOpenChat={() => openRoomChat()} unreadCount={activeRoomUnread} starterTracks={searchTasteTracks} onStartTrack={startRoomTrack} onResync={acceptJoin}
                  room={activeRoom}
                  track={track}
                  queue={queue}
                  currentIndex={currentIndex}
                  isPlaying={isPlaying}
                  duration={duration}
                  canControl={canControl}
                  role={role}
                  volume={volume}
                  muted={muted}
                  liked={likedSet}
                  currentUser={currentUser}
                  pendingRequest={pendingRequest}
                  roleRequests={activeRoom.requests || []}
                  onRequestRole={requestRole}
                  onResolveRequest={resolveRoleRequest}
                  onOpenMembers={() => setMembersOpen(true)}
                  onOpenSettings={requestEditRoom}
                  onFindFull={findFullVersion}
                  onRetryFull={findFullVersion}
                  onLeaveRoom={requestLeaveRoom}
                  onLock={lockToast}
                  onTogglePlay={togglePlay}
                  onNext={nextTrack}
                  onPrev={previousTrack}
                  onSeek={seekTo}
                  onVolume={handleVolume}
                  onToggleMute={toggleMute}
                  onLike={toggleLike}
                  onOpenArtist={openArtistProfile}
                  onAddToPlaylist={requestAddToPlaylist}
                  onInvite={() => setMembersOpen(true)}
                  onSearch={openSearchExperience}
                  onPlayIndex={playIndex}
                  onOpenFull={openFullPlayer}
                  playlists={playlists}
                  likedTracks={likedSet.map((id) => library[id]).filter(Boolean)}
                  canControlRoom={canControlRoom}
                  onRemoveQueueTrack={removeRoomQueueTrack}
                  onClearQueue={clearRoomQueue}
                  onImportPlaylist={importPlaylistToRoom}
                />
              )}
              </StageScroll>
            </ErrorBoundary>

            <ErrorBoundary resetKey="player-dock">
              <PlayerDock
                track={track}
                inRoom={roomPlaybackActive}
                isPlaying={isPlaying}
                playbackStopped={playbackStopped} buffering={buffering || streamRecovering}
                duration={duration}
                liked={likedSet}
                volume={volume}
                muted={muted}
                onTogglePlay={togglePlay}
                onPrev={previousTrack}
                onNext={nextTrack}
                onLike={toggleLike}
                onOpenArtist={openArtistProfile}
                onAddToPlaylist={requestAddToPlaylist}
                onVolume={handleVolume}
                onToggleMute={toggleMute}
                onSeek={seekTo}
                canSeek={canControl}
                onOpenFull={openFullPlayer}
                onToggleQueue={toggleQueuePanel}
                onCycleRepeat={cycleRepeatMode}
                onToggleShuffle={toggleShuffleMode}
                repeatMode={repeatMode}
                shuffleEnabled={shuffleEnabled}
                queueCount={Math.max(0, queue.length - currentIndex - 1)}
                queueOpen={shellQueueOpen}
              />
            </ErrorBoundary>

            <MobileMiniPlayer onPrev={canControl ? previousTrack : undefined} onNext={nextTrack} canControl={canControl}
              track={track}
              isPlaying={isPlaying}
              playbackStopped={playbackStopped} buffering={buffering || streamRecovering}
              duration={duration}
              liked={likedSet}
              onTogglePlay={togglePlay}
              onLike={toggleLike}
              onOpenFull={openFullPlayer}
            />
            <MobileBottomBar onSearch={openSearchExperience} onMenu={()=>setSidebarOpen(true)} {...{onNotifications,unread}}
              view={view}
              inRoom={roomPlaybackActive}
              chatOpen={chatOpen}
              loungeOpen={loungeOpen}
              unreadLoungeCount={loungeUnreadCount}
              unreadRoomCount={activeRoomUnread}
              onNavigate={navigateFromRail}
              onLounge={openLounge}
              onChat={toggleRoomPanel}
            />
          </main>

          {inRoom && !loungeOpen && !shellQueueOpen && (
            <ChatPanel
              unreadRoomCount={activeRoomUnread}
              room={activeRoom}
              activeTab={activeTab}
              onTab={(tab) => {
                setLoungeOpen(false)
                setActiveTab(tab)
              }}
              messages={roomMessages}
              typingMemberId={typingMemberId}
              draft={draft}
              onDraft={handleDraft}
              chatActions={chatActions} onSend={sendMessage}
              onSendVoice={sendVoiceNote}
              onVoiceNotePlay={setVoiceNotePlaying}
              onReact={reactToMessage}
              onClose={() => setChatOpen(false)}
              track={track}
              lyrics={lyrics}
              canControl={canControl}
              onSeek={seekTo}
              onLock={lockToast}
              onRetryLyrics={() => setLyricsRefresh((value) => value + 1)}
              onDeleteMessage={deleteMessage}
              onReply={(message) => {
                const author = memberIndex[message.author] || {}
                setReplyTo({
                  id: message.id,
                  name: author.name || 'Listener',
                  handle: author.handle || 'listener',
                  text: message.type === 'voice' ? 'Voice note' : message.text,
                })
              }}
              replyTo={replyTo}
              onCancelReply={() => setReplyTo(null)}
              currentUser={currentUser}
              canModerate={canModerate}
              memberRoles={activeRoom.roles || {}}
              translateOn={translateOn}
              translating={translating}
              onToggleTranslate={toggleTranslation}
              micOn={micOn}
              micMuted={micMuted} onMuteMic={toggleMicMute} onLeaveVoice={stopMic}
              micLevel={micOn ? micLevel : remoteSpeaking ? 0.62 : 0}
              speaking={voiceSpeaking}
              onToggleMic={toggleMic}
              duckLevel={settings.duckLevel}
              open={chatOpen}
              onOpenLounge={openLounge}
              unreadLoungeCount={loungeUnreadCount}
            />
          )}
          {/* Keep the queue DOM ready so opening does not build every row in the click task. */}
            <div style={{display:shellQueueOpen?'contents':'none'}}><QueueDrawer open={shellQueueOpen} room={roomPlaybackActive ? activeRoom : null}
              queue={queue}
              currentIndex={currentIndex}
              track={track}
              isPlaying={isPlaying}
              onClose={closeQueue}
              onPlayIndex={playIndex}
              onMove={reorderSoloQueue}
              onOpenArtist={openArtistProfile}
              onRemove={removeSoloQueueTrack}
              onClear={clearSoloQueue}
              onShuffle={shuffleSoloQueue}
            /></div>
          {loungeOpen && (
            <PublicLoungeDrawer
              open={loungeOpen}
              messages={loungeMessages}
              currentUser={currentUser}
              members={memberIndex}
              typingMember={loungeTypingMember}
              room={inRoom && view === 'room' ? activeRoom : null}
              inRoom={inRoom && view === 'room'}
              draft={loungeDraft}
              onDraft={handleLoungeDraft}
              chatActions={chatActions} onSend={sendLoungeMessage}
              onSendVoice={sendLoungeVoiceNote}
              onVoiceNotePlay={setLoungeVoicePlaying}
              onReact={reactToLoungeMessage}
              onDelete={deleteLoungeMessage}
              onReply={(message, author) => {
                setLoungeReplyTo({
                  id: message.id,
                  name: author.name || 'Listener',
                  handle: author.handle || 'listener',
                  text: message.type === 'voice' ? 'Voice note' : message.text,
                })
              }}
              replyTo={loungeReplyTo}
              onCancelReply={() => setLoungeReplyTo(null)}
              onClose={closeLounge}
              onOpenRoomChat={openRoomChat}
              onInviteUser={inviteLoungeUser}
              invitingId={loungeInvitingId}
              onLogin={() => openAuth('signin', 'Log in to join the Public Lounge conversation.')}
            />
          )}
          {shellDrawerOpen && (
            <div
              className="chat-scrim"
              onClick={() => {
                if (loungeOpen) closeLounge()
                if (chatOpen) setChatOpen(false)
                if (queueOpen) setQueueOpen(false)
              }}
            />
          )}
        </div>

        <ErrorBoundary resetKey="overlays">
          {pendingInvite && (
            <InviteBanner
              invite={pendingInvite}
              onAccept={() => resolveInvite(pendingInvite.id, true)}
              onDecline={() => resolveInvite(pendingInvite.id, false)}
            />
          )}

        {activityOpen && <ActivityDialog notifications={notifications} onClear={clearNotifications} onClose={()=>setActivityOpen(false)}/>}
        {searchOpen && (
          <SearchOverlay
            query={searchQuery} onQueryChange={setSearchQuery} liked={likedSet} onLike={toggleLike}
            onClose={closeSearchExperience}
            onOpenArtist={openArtistProfile}
            onOpenAlbum={openCatalogAlbum}
            onOpenPlaylist={openCatalogPlaylist}
            onRadio={presentTrack(startTasteRadio)}
            onPlay={presentTrack(playSearchTrack)}
            onQueue={queueSearchTrack}
            onPrefetch={prefetchTrack}
            onAddToPlaylist={requestAddToPlaylist}
            catalog={library}
            suggestions={searchSuggestions}
            recentSearches={recentSearches}
            onSearchCommit={recordSearchQuery}
            onRemoveRecentSearch={removeRecentSearch}
            onClearRecentSearches={clearRecentSearches}
            tasteTracks={searchTasteTracks}
            context={searchContext}
            canControlRoom={canControlRoom}
            canAddToRoom={Boolean(currentUser)}
            pendingTrackId={pendingPlayId}
          />
        )}

        {fullPlayer && (
          <FullPlayer recentIds={recent} onShare={async item=>{
              try {
                await navigator.clipboard.writeText(location.origin+'/watch?v='+encodeURIComponent(item.videoId))
                showToast('Track link copied')
              } catch { showToast('Could not copy the track link') }
            }} onPlayIndex={playIndex} currentIndex={currentIndex} onMove={reorderSoloQueue} onRemove={removeSoloQueueTrack} onPlay={playSearchTrack} onQueue={queueSearchTrack} onOpenAlbum={openCatalogAlbum}
            room={displayRoom}
            inRoom={roomPlaybackActive}
            track={track}
            queue={queue}
            isPlaying={isPlaying}
            playbackStopped={playbackStopped} buffering={buffering || streamRecovering}
            duration={duration}
            volume={volume}
            muted={muted}
            liked={likedSet}
            lyrics={lyrics}
            canControl={canControl}
            onClose={() => setFullPlayer(false)}
            onTogglePlay={togglePlay}
            onPrev={previousTrack}
            onNext={nextTrack}
            onSeek={seekTo}
            onLock={lockToast}
            onLike={toggleLike}
            onOpenArtist={openArtistProfile}
            onAddToPlaylist={requestAddToPlaylist}
            onVolume={handleVolume}
            onToggleMute={toggleMute}
            onRetryLyrics={() => setLyricsRefresh((value) => value + 1)}
            onToggleQueue={toggleQueuePanel}
            onCycleRepeat={cycleRepeatMode}
            onToggleShuffle={toggleShuffleMode}
            repeatMode={repeatMode}
            shuffleEnabled={shuffleEnabled}
            queueCount={Math.max(0, queue.length - currentIndex - 1)}
            translateOn={translateOn}
            translating={translating}
            onToggleTranslate={toggleTranslation}
          />
        )}

        {settingsOpen && currentUser && (
          <SettingsModal
            user={currentUser}
            settings={settings}
            cacheInfo={cacheInfo}
            stats={{
              playlists: playlists.length,
              liked: likedSet.length,
              rooms: rooms.filter((room) => room.createdBy === currentUserId).length,
            }}
            onClose={() => setSettingsOpen(false)}
            onSaveProfile={saveProfile}
            onSaveSettings={saveUserSettings}
            onClearCache={clearAllCaches}
            onClearHistory={clearHistory}
            onSignOut={signOut}
          />
        )}

        {leavePrompt && activeRoom && leavePrompt.roomId === activeRoom.id && (
          <LeaveRoomModal
            prompt={leavePrompt}
            room={activeRoom}
            members={memberIndex}
            onClose={dismissLeavePrompt}
            onAssignLeave={confirmLeaveRoom}
            onKeepBackground={keepRoomInBackground}
          />
        )}

        {membersOpen && activeRoom && (
          <MembersModal
            room={activeRoom}
            currentUserId={currentUserId}
            canModerate={canModerate}
            roles={activeRoom.roles || {}}
            members={memberIndex}
            users={publicUsers}
            requests={activeRoom.requests || []}
            onClose={() => setMembersOpen(false)}
            onInviteUser={inviteUser}
            onCopyLink={() => showToast('Invite link copied')}
            onKick={kickMember}
            onAssignRole={assignRole}
            onResolveRequest={resolveRoleRequest}
          />
        )}

        {roomEditor === 'edit' && activeRoom && (
          <RoomModal starterTracks={searchTasteTracks}
            mode="edit"
            room={activeRoom}
            onClose={() => setRoomEditor(null)}
            onUpdate={updateRoom}
            onDelete={deleteRoom}
          />
        )}

        {roomEditor === 'create' && (
          <RoomModal starterTracks={searchTasteTracks}
            mode="create"
            onClose={() => setRoomEditor(null)}
            onCreate={createRoom}
          />
        )}

        {joinRoomOpen && currentUser && (
          <JoinRoomModal
            onClose={() => setJoinRoomOpen(false)}
            onJoin={joinRoomByCode}
          />
        )}

        {passcodeRoomId && (
          <PasscodeModal
            room={rooms.find((room) => room.id === passcodeRoomId)}
            onClose={() => setPasscodeRoomId(null)}
            onUnlock={unlockPrivateRoom}
          />
        )}

        {authOpen && (
          <AuthModal
            mode={authMode}
            reason={authReason}
            notice={authNotice}
            pendingRoom={pendingRoomCode ? normalizeRoomCode(pendingRoomCode) : ''}
            onClose={() => {
              setAuthOpen(false)
              pendingAuthActionRef.current = null
              setAuthReason('')
              setAuthNotice('')
            }}
            onSwitch={(mode) => {
              setAuthMode(mode)
              setAuthReason('')
              setAuthNotice('')
            }}
            onResetPassword={resetPassword} onCompleteRecovery={completePasswordRecovery} onGoogle={googleSignIn} cloudMode={cloudMode}
            onSignIn={signIn}
            onSignUp={signUp}
          />
        )}

        {playlistDialog && (
          <PlaylistModal
            mode={playlistDialog.mode}
            playlist={playlistDialog.playlist}
            onClose={() => {
              setPlaylistDialog(null)
              setPendingPlaylistTrack(null)
            }}
            onSubmit={submitPlaylist}
          />
        )}

          {addTrack && (
            <AddToPlaylistModal
              track={addTrack}
              playlists={playlists}
              onClose={() => setAddTrack(null)}
              onAdd={(playlistId) => addTrackToPlaylist(playlistId, addTrack)}
              onCreate={(candidate) => {
                setAddTrack(null)
                openCreatePlaylist(candidate)
              }}
            />
          )}
        </ErrorBoundary>

        <ToastViewport toast={toast} onDismiss={() => setToast(null)}>
          <PreviewEndedCard
            visible={previewCard}
            onSignIn={() => { setPreviewCard(false); openAuth('signin', GUEST_PREVIEW_BANNER) }}
            onReplay={replayGuestPreview}
            onDismiss={() => setPreviewCard(false)}
          />
        </ToastViewport>
      </div>
    </LazyMotion></MotionConfig></SocialContext.Provider>
    </MembersContext.Provider>
    </ArtworkContext.Provider>
  )
}
