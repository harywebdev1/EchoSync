import { useCallback, useEffect, useState } from 'react'

export function documentTitle({isPlaying,track,view,room,artist,playlist,profile,searchQuery,searchOpen}) {
  if(isPlaying && track?.id && track.id!=='empty')return `▶ ${track.title} • ${track.artist} - EchoSync`
  if(searchOpen && searchQuery?.trim())return `${searchQuery.trim()} - Search - EchoSync`
  if(view==='room' && room?.name)return `${room.name} (Live Room) - EchoSync`
  if(view==='artist' && artist?.name)return `${artist.name} - EchoSync`
  if((view==='playlist' || view==='library') && playlist?.name)return `${playlist.name} - EchoSync`
  if(view==='user' && profile?.handle)return `${profile.displayName || profile.name || profile.handle} (@${profile.handle.replace(/^@/,'')}) - EchoSync`
  return ({library:'Library - EchoSync',rooms:'Rooms - EchoSync',playlist:'Playlist - EchoSync',artist:'Artist - EchoSync'})[view] || 'EchoSync'
}

// Loaded route metadata can arrive after navigation; key it to that route so
// a previous page's late response cannot replace the current tab title.
export function useDocumentTitle(options, routeKey) {
  const [loaded,setLoaded]=useState(null)
  const onTitle=useCallback(name=>setLoaded({key:routeKey,name}),[routeKey])
  const name=loaded?.key===routeKey?loaded.name:null
  const title=documentTitle({...options,
    artist:{...options.artist,name:name || options.artist?.name},
    playlist:{...options.playlist,name:name || options.playlist?.name},
    profile:{...options.profile,displayName:name || options.profile?.displayName},
  })
  useEffect(()=>{document.title=title},[title])
  useEffect(()=>()=>{document.title='EchoSync'},[])
  return onTitle
}
