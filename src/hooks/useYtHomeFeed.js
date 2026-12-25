import { useEffect, useMemo, useState } from 'react'
import { fetchYtSearch, fetchYtRadio, fetchYtCharts } from '../lib/appServices.js'
import { isMusicRecommendation, recommendationVideoId } from '../core/musicEligibility.js'
import { getCanonicalSongStem } from '../core/trackIdentity.js'

function unique(tracks) {
  const seen=new Set()
  return tracks.filter(isMusicRecommendation).filter(track=>{const key=getCanonicalSongStem(track);if(seen.has(key))return false;seen.add(key);return true})
}
export function useYtHomeFeed({profile,recentTracks=[],libraryTracks=[],liked=[]}={}) {
  const [rotation,setRotation]=useState(0)
  const [feed,setFeed]=useState({quick:[],mixed:[],fresh:[],supermix:[],status:'loading'})
  const likedTracks=liked.map(id=>libraryTracks.find(track=>track.id===id)).filter(Boolean)
  const candidates=unique([recentTracks[0],likedTracks[0],...(profile?.sessionMomentum || []),...recentTracks,...likedTracks].filter(Boolean))
  const seeds=[...new Set(candidates.map(recommendationVideoId).filter(Boolean))].slice(0,2)
  const seedKey=seeds.join('|'),search=profile?.searches?.[0]?.query || ''
  useEffect(()=>{
    let cancelled=false
    setFeed(previous=>({...previous,status:'loading'}))
    ;(async()=>{
      let ids=seedKey.split('|').filter(Boolean)
      if(!ids.length && search){const results=await fetchYtSearch(search,5);const id=results.filter(isMusicRecommendation).map(recommendationVideoId).find(Boolean);if(id)ids=[id]}
      const lists=ids.length?await Promise.all(ids.map(id=>fetchYtRadio(id,{limit:40,fresh:rotation>0}))):[await fetchYtCharts({fresh:rotation>0})]
      const pool=unique(Array.from({length:Math.max(0,...lists.map(list=>list.length))},(_,index)=>lists.map(list=>list[index])).flat().filter(Boolean))
      const offset=pool.length?(rotation*8)%pool.length:0,tracks=[...pool.slice(offset),...pool.slice(0,offset)]
      if(cancelled)return
      if(!tracks.length){
        setFeed(previous=>({...previous,status:'error'}))
        return
      }
      setFeed({quick:tracks.slice(0,24),mixed:tracks.slice(0,24),fresh:tracks.slice(8,32),supermix:tracks.slice(0,40),status:'ready'})
    })().catch(()=>{if(!cancelled)setFeed(previous=>({...previous,status:'error'}))})
    return()=>{cancelled=true}
  },[seedKey,search,rotation,profile?.homeEvents])
  const familiar=useMemo(()=>unique([...recentTracks,...likedTracks]).slice(0,12),[recentTracks,liked.join('|'),libraryTracks])
  return {...feed,familiar,refresh:()=>setRotation(value=>value+1)}
}
