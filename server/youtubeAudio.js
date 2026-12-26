let youtubeClientPromise
const cache = new Map()
const inflight = new Map()

// A resolved URL is not proof of playable media. Sample the initial bytes and
// a later range before caching it; this does not guarantee future availability.
export async function verifyAudioRanges(streamUrl, {fetchImpl=globalThis.fetch,timeoutMs=1200} = {}) {
  try {
    const url=new URL(streamUrl)
    if(url.protocol!=='https:' || url.username || url.password || (url.port && url.port!=='443') || !(url.hostname==='googlevideo.com' || url.hostname.endsWith('.googlevideo.com')))return false
    const signal=AbortSignal.timeout(timeoutMs)
    for(const [start,end] of [[0,1023],[65536,131071]]){
      const response=await fetchImpl(url,{method:'GET',headers:{range:`bytes=${start}-${end}`,accept:'*/*','accept-encoding':'identity','user-agent':'Mozilla/5.0',referer:'https://www.youtube.com/',origin:'https://www.youtube.com'},redirect:'error',signal})
      const valid=response.status===206 && new RegExp(`^bytes ${start}-${end}/[0-9]+$`,'i').test(response.headers.get('content-range') || '')
      if(!valid){await response.body?.cancel();return false}
      const reader=response.body?.getReader()
      if(!reader)return false
      const first=await reader.read()
      await reader.cancel()
      if(first.done || !first.value?.byteLength)return false
    }
    return true
  }catch{return false}
}

async function youtubeClient() {
  if (!youtubeClientPromise) {
    youtubeClientPromise = import('youtubei.js')
      .then(({ Innertube }) => Innertube.create({
        lang: 'en', location: 'US',
        generate_session_locally:true, retrieve_player:false, retrieve_innertube_config:false,
        fetch: (input, init = {}) => {
          const deadline = AbortSignal.timeout(3500)
          const signal = init.signal ? AbortSignal.any([init.signal, deadline]) : deadline
          return globalThis.fetch(input, { ...init, signal })
        },
      }))
      .catch(error => { youtubeClientPromise = null; throw error })
  }
  return youtubeClientPromise
}

export async function extractYouTubeAudio(videoId, {clientFactory=youtubeClient,fetchImpl=globalThis.fetch} = {}) {
  const now = Date.now()
  for (const [key, entry] of cache) if (entry.expiresAt <= now) cache.delete(key)
  if (cache.has(videoId)) return cache.get(videoId).data
  if (inflight.has(videoId)) return inflight.get(videoId)
  const task = (async () => {
    const client = await clientFactory()
    return Promise.any(['ANDROID', 'IOS', 'ANDROID_VR'].map(async clientType => {
        const info = await client.getBasicInfo(videoId, { client: clientType })
        const format = info.chooseFormat({ type: 'audio', quality: 'best', format:'mp4' })
        const streamUrl = format.url
        if (!streamUrl) throw new Error('No direct audio URL')
        if(!await verifyAudioRanges(streamUrl,{fetchImpl}))throw new Error('Audio range verification failed')
        const data = { url: streamUrl, mimeType: format.mime_type || 'audio/mp4',
          bitrate: Number(format.bitrate || format.average_bitrate) || 0,
          duration: Number(info.basic_info?.duration) || Math.round(Number(format.approx_duration_ms || 0) / 1000) || 0,
          title: info.basic_info?.title || '', author: info.basic_info?.author || '',
          thumbnail: info.basic_info?.thumbnail?.[0]?.url || '' }
        const signedExpiry = Number(new URL(data.url).searchParams.get('expire')) * 1000
        const expiresAt = Math.min(Date.now() + 15 * 60_000, signedExpiry > 0 ? signedExpiry - 60_000 : Infinity)
        if (cache.size >= 200) cache.delete(cache.keys().next().value)
        if (expiresAt > Date.now()) cache.set(videoId, { data, expiresAt })
        return data
    }))
  })().finally(() => inflight.delete(videoId))
  inflight.set(videoId, task)
  return task
}

export function createYoutubeAudioHandler({ resolve = extractYouTubeAudio, timeoutMs = 3500, origins = process.env.NATIVE_APP_ORIGINS || '' } = {}) {
  const allowed = new Set(origins.split(',').map(value => value.trim()).filter(value => value && value !== 'null' && value !== '*'))
  return async function youtubeAudioHandler(req, res) {
    const origin = req.headers?.origin
    if (allowed.has(origin)) {
      res.setHeader('Vary', 'Origin')
      res.setHeader('Access-Control-Allow-Origin', origin)
      res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS')
      if (req.method === 'OPTIONS') {
        res.statusCode = 204
        res.end()
        return
      }
    }
    res.setHeader('Content-Type', 'application/json; charset=utf-8')
    res.setHeader('Cache-Control', 'no-store')
    const fail = (status, error) => { if (!res.destroyed) { res.statusCode = status; res.end(JSON.stringify({ error })) } }
    if (req.method !== 'GET') { res.setHeader('Allow', 'GET'); fail(405, 'Method not allowed'); return }
    const url = new URL(req.originalUrl || req.url, 'http://localhost')
    const videoId = req.query?.videoId ?? url.searchParams.get('videoId') ?? url.pathname.match(/\/api\/youtube\/audio\/([^/]+)\/?$/)?.[1]
    if (typeof videoId !== 'string' || !/^[A-Za-z0-9_-]{11}$/.test(videoId)) { fail(400, 'Invalid video id'); return }
    let timer
    let close
    try {
      const disconnected = new Promise((_, reject) => { close = () => reject(new Error('Client disconnected')); res.once('close', close) })
      const deadline = new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('Resolver deadline')), timeoutMs) })
      const data = await Promise.race([resolve(videoId), deadline, disconnected])
      if (!res.destroyed) res.end(JSON.stringify(data))
    } catch { fail(502, 'Unable to resolve audio') }
    finally { clearTimeout(timer); res.off('close', close) }
  }
}

export const youtubeAudioHandler = createYoutubeAudioHandler()
