import { useEffect, useRef, useState } from 'react'
import { fetchYtAlbum, fetchWatchTrack, fetchYtRadio } from '../lib/appServices.js'
import { UniversalTrackRow } from '../components/ui/UniversalTrackRow.jsx'
import { UniversalButton } from '../components/ui/UniversalButton.jsx'
export function CatalogRouteView({route,onPlay,onQueue,onLike,liked,onOpenArtist}) {
  const [state,setState]=useState({status:'loading',tracks:[]})
  const play=useRef(onPlay);play.current=onPlay
  useEffect(()=>{
    let cancelled=false
    setState({status:'loading',tracks:[]})
    const load=async()=>{
      if(route.view==='album') return fetchYtAlbum({browseId:route.browseId,name:route.name})
      const track=await fetchWatchTrack(route.videoId)
      if(!track)throw new Error('Track unavailable')
      const radio=await fetchYtRadio(route.videoId).catch(()=>[])
      return [track,...radio.filter(item=>item.id!==track.id)]
    }
    load().then(tracks=>{if(!cancelled){setState({status:'ready',tracks});if(route.view==='watch'&&tracks[0])play.current(tracks[0],tracks)}}).catch(()=>{if(!cancelled)setState({status:'error',tracks:[]})})
    return()=>{cancelled=true}
  },[route.view,route.videoId,route.browseId,route.name])
  const tracks=state.tracks
  return <section className="library-page"><h1>{route.view==='album'?route.name:tracks[0]?.title || 'Track'}</h1>{state.status==='loading'?<p>Loading…</p>:state.status==='error'?<p>This release could not load. Try again later.</p>:<><div className="playlist-detail-actions"><UniversalButton variant="primary" disabled={!tracks.length} onClick={()=>onPlay(tracks[0],tracks)}>▶ {route.view==='album'?'Play Album':'Play'}</UniversalButton><UniversalButton variant="glass" disabled={!tracks.length} onClick={()=>{const shuffled=tracks.map(track=>({track,key:Math.random()})).sort((a,b)=>a.key-b.key).map(item=>item.track);onPlay(shuffled[0],shuffled)}}>Shuffle</UniversalButton></div>{tracks.map(track=><UniversalTrackRow key={track.id} track={track} tracks={tracks} onPlay={onPlay} onLike={onLike} onQueue={onQueue} onOpenArtist={onOpenArtist} liked={liked.includes(track.id)}/>)}</>}</section>
}
