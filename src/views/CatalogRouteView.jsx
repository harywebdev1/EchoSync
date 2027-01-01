import { Cover } from '../components/Cover.jsx'
import { ArtistLinks } from '../components/ArtistLinks.jsx'
import { Play, Shuffle } from 'lucide-react'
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
  const shared = route.view === 'watch'
  const first = tracks[0]
  const rows = shared ? tracks.slice(1) : tracks
  return <section className="library-page catalog-release">
    {state.status==='loading' ? <p role="status">Loading…</p> : !first ?
      <p role="alert">This release could not load. Try again later.</p> : <>
      <header className="release-head">
        <Cover track={first} size="release-cover"/>
        <div className="release-copy">
          <h1>{shared ? first.title : route.name}</h1>
          {shared && <ArtistLinks track={first} onOpenArtist={onOpenArtist}/>}
          <div className="playlist-detail-actions">
            <UniversalButton variant="primary" onClick={()=>onPlay(first,tracks)}><Play size={16}/>{shared?'Play':'Play Album'}</UniversalButton>
            {tracks.length>1 && <UniversalButton variant="glass" onClick={()=>{
              const shuffled=tracks.map(track=>({track,key:Math.random()})).sort((a,b)=>a.key-b.key).map(item=>item.track)
              onPlay(shuffled[0],shuffled)
            }}><Shuffle size={16}/> Shuffle</UniversalButton>}
          </div>
        </div>
      </header>
      {shared && rows.length>0 && <h2>Up next</h2>}
      {rows.map(track=><UniversalTrackRow key={track.id} track={track} tracks={tracks} onPlay={onPlay} onLike={onLike} onQueue={onQueue} onOpenArtist={onOpenArtist} liked={liked.includes(track.id)}/>)}
    </>}
  </section>
}
