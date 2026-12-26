const warmAudio = new Map()
const resolvedTracks = new Map()
const readyTracks = new Map()
export function getPreloadedTrack(id) {
  const entry = readyTracks.get(id)
  if (!entry || entry.expiresAt <= Date.now()) { readyTracks.delete(id); if (entry) resolvedTracks.delete(id); return null }
  return entry.track
}
const MAX_WARM_TRACKS = 5

export function evictPreloadedTrack(id) {
  const url=readyTracks.get(id)?.track?.streamUrl
  readyTracks.delete(id)
  resolvedTracks.delete(id)
  if (url) releaseWarmAudio(url)
}

function releaseWarmAudio(url) {
  const audio = warmAudio.get(url)
  if (!audio) return
  warmAudio.delete(url)
  try {
    audio.pause()
    audio.removeAttribute('src')
    audio.load()
  } catch { /* Detached audio may already be unavailable. */ }
}

function trimWarmAudio() {
  while (warmAudio.size > MAX_WARM_TRACKS) releaseWarmAudio(warmAudio.keys().next().value)
}

function rememberReady(id, entry) {
  readyTracks.set(id, entry)
  while (readyTracks.size > 10) evictPreloadedTrack(readyTracks.keys().next().value)
}

function warmStream(url) {
  if (!url) return null
  if (warmAudio.has(url)) return warmAudio.get(url)
  try {
    const audio = new Audio()
    audio.preload = 'auto'
    audio.src = url
    warmAudio.set(url, audio)
    audio.load()
    trimWarmAudio()
    return audio
  } catch {
    releaseWarmAudio(url)
  }
}

export function preloadTrack(track, { resolve, force = false } = {}) {
  const id = track?.id
  if (!id || id === 'empty' || /^http/i.test(id)) return Promise.resolve(null)
  if (readyTracks.has(id) && !getPreloadedTrack(id)) resolvedTracks.delete(id)
  if (!force && resolvedTracks.has(id)) return resolvedTracks.get(id)
  if (force) evictPreloadedTrack(id)
  const task = Promise.resolve()
    .then(() => (typeof resolve === 'function' ? resolve(track) : track))
    .then((resolved) => {
      if (resolvedTracks.get(id) !== task) return null
      const candidate = resolved && typeof resolved === 'object' ? resolved : track
      if (candidate?.streamUrl && !candidate.preview) {
        const audio = warmStream(candidate.streamUrl)
        if (!audio) {
          resolvedTracks.delete(id)
          return candidate
        }
        const ownsAudio = () => resolvedTracks.get(id) === task && warmAudio.get(candidate.streamUrl) === audio
        const confirm = () => {
          if (!ownsAudio()) return
          if (!Number.isFinite(audio?.duration) || audio.duration < 60) { resolvedTracks.delete(id); return }
          let expiresAt = Date.now() + 10 * 60_000
          try {
            const url = new URL(candidate.streamUrl, location.origin)
            const stream = url.searchParams.has('url') ? new URL(url.searchParams.get('url')) : url
            const signedExpiry = Number(stream.searchParams.get('expire')) * 1000
            if (signedExpiry) expiresAt = Math.min(expiresAt, signedExpiry - 60000)
          } catch { /* Relative native streams use the bounded cache lifetime. */ }
          rememberReady(id, { track: { ...candidate, duration: audio.duration }, expiresAt })
        }
        if (audio?.readyState >= 1) confirm()
        else audio?.addEventListener('loadedmetadata', confirm, { once:true })
        audio?.addEventListener('error', () => { if (ownsAudio()) { evictPreloadedTrack(id); releaseWarmAudio(candidate.streamUrl) } }, { once:true })
      }
      if (!candidate?.streamUrl && candidate?.youtubeVideoId) rememberReady(id,{track:candidate,expiresAt:Date.now()+10*60000})
      if (!resolved?.streamUrl && !resolved?.youtubeVideoId && resolvedTracks.get(id) === task) resolvedTracks.delete(id)
      return candidate || null
    })
    .catch(() => { if (resolvedTracks.get(id) === task) resolvedTracks.delete(id); return null })
  resolvedTracks.set(id, task)
  while (resolvedTracks.size > MAX_WARM_TRACKS * 2) {
    resolvedTracks.delete(resolvedTracks.keys().next().value)
  }
  return task
}

export function preloadQueueWindow({ queue = [], currentIndex = 0, repeatMode = 'off', resolve }) {
  if (!queue.length || repeatMode === 'one') return []
  const nextIndex = currentIndex + 1 < queue.length ? currentIndex + 1 : repeatMode === 'all' ? 0 : -1
  const afterIndex = nextIndex >= 0 && nextIndex + 1 < queue.length ? nextIndex + 1 : repeatMode === 'all' ? 0 : -1
  return [nextIndex, afterIndex]
    .filter((index, position, list) => index >= 0 && index !== currentIndex && list.indexOf(index) === position)
    .map((index) => preloadTrack(queue[index], { resolve }))
}

export function preloadCandidateAt(queue, index, resolve) {
  const candidate = queue[index]
  if (!candidate) return Promise.resolve(null)
  return preloadTrack(candidate, { resolve })
}

export function clearPreloadSession() {
  readyTracks.clear()
  resolvedTracks.clear()
  for (const url of warmAudio.keys()) releaseWarmAudio(url)
}
