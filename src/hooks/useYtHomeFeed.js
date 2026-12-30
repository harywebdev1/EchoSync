import { useEffect, useMemo, useState } from 'react'
import { fetchYtSearch, fetchYtRadio, fetchYtCharts } from '../lib/appServices.js'
import { isMusicRecommendation, recommendationVideoId } from '../core/musicEligibility.js'
import { unique, homeMix } from '../core/homeMix.js'

export function useYtHomeFeed({profile,recentTracks=[],libraryTracks=[],owner,liked=[]}={}) {
  const [rotation,setRotation]=useState(0)
  const [feed,setFeed]=useState({quick:[],mixed:[],fresh:[],supermix:[],status:'loading'})
  const likedTracks=liked.map(id=>libraryTracks.find(track=>track.id===id)).filter(Boolean)
  const candidates=unique([recentTracks[0],likedTracks[0],...(profile?.sessionMomentum || []),...recentTracks,...likedTracks].filter(Boolean))
  const seeds=[...new Set(candidates.map(recommendationVideoId).filter(Boolean))].slice(0,2)
  const seedKey=seeds.join('|'),search=profile?.searches?.[0]?.query || ''
  useEffect(()=>{
    let cancelled=false
    setFeed(previous=>previous.owner===owner ? {...previous,status:'loading'} : {owner,quick:[],mixed:[],fresh:[],supermix:[],status:'loading'})
    ;(async()=>{
      let ids=seedKey.split('|').filter(Boolean)
      if(!ids.length && search){const results=await fetchYtSearch(search,5).catch(()=>[]);const id=results.filter(isMusicRecommendation).map(recommendationVideoId).find(Boolean);if(id)ids=[id]}
      if(cancelled)return
      const pool=await homeMix(ids,id=>fetchYtRadio(id,{limit:40,fresh:rotation>0}),()=>cancelled?[]:fetchYtCharts({fresh:rotation>0}))
      const offset=pool.length?(rotation*8)%pool.length:0,tracks=[...pool.slice(offset),...pool.slice(0,offset)]
      if(cancelled)return
      if(!tracks.length){
        setFeed(previous=>({...previous,status:'error'}))
        return
      }
      setFeed({owner,quick:tracks.slice(0,24),mixed:tracks.slice(0,24),fresh:tracks.slice(8,32),supermix:tracks.slice(0,40),status:'ready'})
    })().catch(()=>{if(!cancelled)setFeed(previous=>({...previous,status:'error'}))})
    return()=>{cancelled=true}
  },[owner,seedKey,search,rotation,profile?.homeEvents])
  const familiar=useMemo(()=>unique([...recentTracks,...likedTracks]).slice(0,12),[recentTracks,liked.join('|'),libraryTracks])
  const visible=feed.owner===owner ? feed : {quick:[],mixed:[],fresh:[],supermix:[],status:'loading'}
  return {...visible,familiar,refresh:()=>setRotation(value=>value+1)}
}
