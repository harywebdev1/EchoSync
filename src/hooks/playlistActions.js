import { sanitizeTrack, uid } from '../lib/appServices.js'
import { getSupabaseClient } from '../lib/supabaseClient.js'
import { shuffleList } from '../core/shuffleList.js'

export function createPlaylistActions({
    currentUser, currentUserId, settings, library, libraryRef, playlists, activePlaylistId,
    playlistDialog, pendingPlaylistTrack, setPlaylistDialog, setPendingPlaylistTrack,
    setPlaylists, setActivePlaylistId, setAddTrack, requireAuth, navigateView,
    rememberTrack, recordTasteSignal, showToast, playSoloQueue,
}) {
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
        rememberTrack(pendingPlaylistTrack)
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
    rememberTrack(candidate)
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

  function startPlaylist(playlist, shuffle) {
    const type = shuffle ? 'shufflePlaylist' : 'playPlaylist'
    if (requireAuth({ type, playlist }, 'Log in to play your saved playlists.')) return
    if (!playlist?.trackIds?.length) {
      showToast('This playlist is still empty.', 'lock')
      return
    }
    if (shuffle) {
      playSoloQueue(shuffleList(playlist.trackIds), 0)
      showToast('Shuffling your playlist')
      return
    }
    playlist.trackIds.forEach(id => {
      if (library[id]) rememberTrack(library[id])
    })
    playSoloQueue(playlist.trackIds, 0)
  }

  const playPlaylist = playlist => startPlaylist(playlist, false)
  const shufflePlaylist = playlist => startPlaylist(playlist, true)

  return {
    openCreatePlaylist, openEditPlaylist, submitPlaylist, deletePlaylist,
    addTrackToPlaylist, removeTrackFromPlaylist, sharePlaylist, openPlaylist,
    playPlaylist, shufflePlaylist,
  }
}
