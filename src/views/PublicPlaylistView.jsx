import { useEffect, useState } from 'react'
import { fetchYtPlaylist } from '../lib/appServices.js'
import { getSupabaseClient } from '../lib/supabaseClient.js'
import { useSocial } from '../components/social/SocialContext.jsx'
import { UniversalTrackRow } from '../components/ui/UniversalTrackRow.jsx'

export function PublicPlaylistView({ members, onOpenChannel, onTitle, id, localPlaylist, library, onPlay, onSignIn, onLike, onQueue, onOpenArtist, liked=[] }) {
  const social=useSocial()
  const [attempt,retry]=useState(0)
  const [state,setState]=useState({status:'loading',playlist:null})
  useEffect(()=>{
    let cancelled=false
    setState({status:'loading',playlist:null})
    ;(async()=>{
      const providerPlaylist=/^(VL|PL|OLAK5uy|RD|UU|LL|FL)/.test(id)
      const client=providerPlaylist?null:await getSupabaseClient()
      let playlist
      if(providerPlaylist)playlist=await fetchYtPlaylist(id)
      else if(client){ const result=await client.from('playlists').select('id,owner_id,name,description,visibility,tracks').eq('id',id).eq('visibility','public').maybeSingle();if(result.error)throw result.error;playlist=result.data }
      else if(localPlaylist?.visibility==='public') playlist={...localPlaylist,owner_id:social.currentUser?.id,tracks:localPlaylist.trackIds.map(key=>library[key]).filter(Boolean)}
      if(!cancelled)setState({status:playlist?'ready':'missing',playlist})
    })().catch(()=>{if(!cancelled)setState({status:'error',playlist:null})})
    return()=>{cancelled=true}
  },[id,attempt,localPlaylist?.id,localPlaylist?.visibility])
  useEffect(()=>{if(state.playlist?.name)onTitle?.(state.playlist.name)},[state.playlist?.name,onTitle])
  if(state.status!=='ready')return <section className="library-page"><h2>{state.status==='loading'?'Loading playlist…':state.status==='error'?'Playlist could not load':'Playlist unavailable'}</h2>{state.status==='error' && <button className="text-btn" onClick={()=>retry(n=>n+1)}>Try again</button>}</section>
  const playlist=state.playlist,tracks=playlist.tracks || []
  const owner = playlist.owner_id && members?.[playlist.owner_id]
  return <section className="library-page public-playlist"><span className="eyebrow">PUBLIC PLAYLIST</span><h1>{playlist.name}</h1>
    {owner?.handle && <button className="text-btn" onClick={()=>onOpenChannel(owner)}>@{owner.handle}</button>}
    <p>{playlist.description}</p><div className="playlist-detail-actions"><button className="primary-btn" disabled={!tracks.length} onClick={()=>onPlay(tracks[0],tracks)}>▶ Play Playlist</button><button className="text-btn" onClick={()=>social.currentUser?social.savePublicPlaylist(playlist):onSignIn()}>+ Save to Library</button></div>{tracks.map(track=><UniversalTrackRow key={track.id} track={track} tracks={tracks} onPlay={onPlay} onLike={onLike} onQueue={onQueue} onOpenArtist={onOpenArtist} liked={liked.includes(track.id)}/>)}</section>
}
