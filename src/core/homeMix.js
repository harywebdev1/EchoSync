import { isMusicRecommendation } from './musicEligibility.js'
import { getCanonicalSongStem } from './trackIdentity.js'

export function unique(tracks) {
  const seen=new Set()
  return tracks.filter(isMusicRecommendation).filter(track=>{const key=getCanonicalSongStem(track);if(seen.has(key))return false;seen.add(key);return true})
}

export async function homeMix(ids, radio, charts) {
  const results = await Promise.allSettled(ids.map(id => radio(id)))
  const lists = results.flatMap(result => result.status === 'fulfilled' && Array.isArray(result.value) ? [result.value] : [])
  const rows = Math.max(0, ...lists.map(list => list.length))
  const pool = unique(Array.from({ length: rows }, (_, i) => lists.map(list => list[i])).flat().filter(Boolean))
  return pool.length ? pool : unique(await charts())
}
