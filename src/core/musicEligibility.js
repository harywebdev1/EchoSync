const nursery = /kids[\s_-]*learning[\s_-]*tube|cocomelon|coco melon|nursery[\s_-]*rhymes?|baby[\s_-]*shark|little[\s_-]*baby[\s_-]*bum|pinkfong|chu[\s_-]*chu[\s_-]*tv|children'?s songs?|kids songs?|baby songs?/i
export function isMusicRecommendation(track) {
  const metadata=[track?.title,track?.artist,track?.channel,track?.author,...(track?.artists || []).map(artist=>artist.name),typeof track?.album==='object'?track.album.name:track?.album].filter(Boolean).join(' ')
  return Boolean(track?.id && !track.preview && !(Number(track.duration)>0 && Number(track.duration)<60) && !nursery.test(metadata))
}
export function recommendationVideoId(track) {
  const id=track?.youtubeVideoId || track?.videoId || (String(track?.id || '').startsWith('yt-')?track.id.slice(3):'')
  return /^[A-Za-z0-9_-]{11}$/.test(id)?id:''
}
