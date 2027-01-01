import { createPlaylistActions } from '../src/hooks/playlistActions.js'
import { createSoloQueueActions } from '../src/hooks/soloQueueActions.js'
import { homeMix } from '../src/core/homeMix.js'
import { preloadTrack, getPreloadedTrack, clearPreloadSession, evictPreloadedTrack } from '../src/services/preloadManager.js'
import { createYoutubeAudioHandler } from '../server/youtubeAudio.js'
import { createApiResolver, proxyMedia } from '../src/platform/api.js'
import { createWebMediaSession } from '../src/platform/web/mediaSession.js'
import { sharedLookup } from '../src/services/sharedLookup.js'
import { watchStall } from '../src/services/stallWatch.js'
import { playbackFadeGain } from '../src/core/playbackFade.js'
import { createRemoteVoice } from '../src/services/remoteVoice.js'
import { buildSoloPlayOrder } from '../src/core/soloQueue.js'
import { getEventListeners } from 'node:events'
import { waitForMediaReady } from '../src/services/mediaReady.js'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createYouTubeBridge } from '../src/services/youtubePlayer.js'

async function setup(t) {
  t.mock.timers.enable({ apis: ['Date','setInterval','setTimeout'], now: 1000 })
  const model = {time:0, status:1, playing:true, volume:1}
  const calls = []
  let events
  class Player {
    constructor(_, options) { events = options.events }
    loadVideoById() { model.time=0 }
    getCurrentTime() { return model.time }
    getDuration() { return model.duration ?? 180 }
    getPlayerState() { return model.status }
    seekTo(time) { model.time = time }
    playVideo() { calls.push('play') }
    pauseVideo() {}
    mute() {}
    unMute() {}
    setVolume() {}
    destroy() {}
  }
  globalThis.window = { YT:{Player}, location:{origin:'http://localhost'} }
  globalThis.document = { createElement:()=>({remove(){}}) }
  const bridge = await createYouTubeBridge({
    host:{appendChild(){}}, videoId:'fixture', state:()=>model,
    onDuration(){}, onProgress(){}, onBlocked(){},
    onPlaying:()=>calls.push('playing'), onBuffering:()=>calls.push('waiting'),
    onEnded:()=>calls.push('ended'), onError:reason=>calls.push(reason),
  })
  t.after(()=>{bridge.destroy();delete globalThis.window;delete globalThis.document})
  events.onReady()
  events.onStateChange({data:1})
  calls.length = 0
  return {model, calls, events, bridge, tick:ms=>t.mock.timers.tick(ms)}
}

test('normal five-second buffer resumes without replacement', async t=>{
  const {model,calls,tick} = await setup(t)
  model.time=4
  tick(250)
  model.status=3
  tick(5500)
  model.status=1
  model.time=5
  tick(250)
  assert.deepEqual(calls,['waiting','playing'])
})

test('pause is respected and a real stall fails only once', async t=>{
  const {model,calls,tick,bridge} = await setup(t)
  model.playing=false
  bridge.pauseVideo()
  tick(20000)
  assert.deepEqual(calls,[])
  model.playing=true
  bridge.playVideo()
  tick(20000)
  assert.deepEqual(calls,['play','waiting','stalled'])
})

test('early ending does not advance the queue', async t=>{
  const {events,model,calls} = await setup(t)
  model.time=5
  events.onStateChange({data:0})
  assert.deepEqual(calls,['interrupted'])
})

test('natural ending advances once', async t=>{
  const {events,model,calls} = await setup(t)
  model.time=179.9
  events.onStateChange({data:0})
  events.onStateChange({data:0})
  assert.deepEqual(calls,['ended'])
})

test('media retry releases all listeners on success, failure and timeout', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const audio = new EventTarget()
  for (const event of ['loadedmetadata', 'canplay', 'error', 'timeout']) {
    const result = waitForMediaReady(audio)
    if (event === 'timeout') t.mock.timers.tick(1500)
    else audio.dispatchEvent(new Event(event))
    assert.equal(await result, event === 'loadedmetadata' || event === 'canplay')
    for (const type of ['loadedmetadata', 'canplay', 'error']) {
      assert.equal(getEventListeners(audio, type).length, 0)
    }
  }
})

test('seeded queue keeps current track first without duplicates', () => {
  const ids = ['a', 'b', 'c', 'b', null, 'd']
  const order = buildSoloPlayOrder(ids, 'c', 42)
  assert.equal(order[0], 'c')
  assert.deepEqual(order, buildSoloPlayOrder(ids, 'c', 42))
  assert.deepEqual(order.sort(), ['a','b','c','d'])
})

test('late voice cleanup cannot remove a restarted stream', t => {
  t.mock.timers.enable({apis:['setTimeout']})
  const previous = globalThis.Audio
  t.after(() => { if (previous) globalThis.Audio = previous
    else delete globalThis.Audio })
  globalThis.Audio = class extends EventTarget {
    pause() {}
    removeAttribute() {}
    load() {}
  }
  const entries = {}
  const voice = createRemoteVoice({
    remoteAudioQueueRef:{current:{entries}}, activeRoomRef:{current:'r'},
    tabIdRef:{current:'local'}, remoteVoiceTimersRef:{current:{}}, setRemoteVoice() {}
  })
  const packet = {roomId:'r', userId:'u', sender:'remote'}
  voice.pushRemoteAudioChunk(packet)
  const old = entries['r:u']
  voice.stopRemoteAudio('r','u')
  voice.pushRemoteAudioChunk(packet)
  const fresh = entries['r:u']
  assert.notEqual(old, fresh)
  old.audio.dispatchEvent(new Event('ended'))
  t.mock.timers.tick(1500)
  assert.equal(entries['r:u'], fresh)
  voice.cleanupAllRemoteVoice()
  assert.deepEqual(entries,{})
})

test('fade follows media position through stalls, seeks and natural end', () => {
  assert.deepEqual([90, 98, 98, 98, 40, 99, 100].map(time => playbackFadeGain(time, 100, 4)),
    [1, 0.5, 0.5, 0.5, 1, 0.25, 0])
  assert.equal(playbackFadeGain(99, Infinity, 4), 1)
  assert.equal(playbackFadeGain(99, NaN, 4), 1)
  assert.equal(playbackFadeGain(99, 100, 0), 1)
})

test('a short burst followed by another stall still triggers one recovery', t => {
  t.mock.timers.enable({apis:['setTimeout']})
  const audio = { currentTime: 4, readyState: 2 }
  const events = []
  const start = () => watchStall(audio, () => true, status => events.push(status))
  start()
  audio.currentTime = 4.2
  t.mock.timers.tick(8000)
  assert.deepEqual(events, [])
  t.mock.timers.tick(8000)
  assert.deepEqual(events, ['stalled'])
  const cancel = start()
  audio.currentTime = 5
  t.mock.timers.tick(8000)
  cancel()
  t.mock.timers.tick(8000)
  assert.deepEqual(events, ['stalled'])
  start()
  audio.readyState = 4
  audio.currentTime = 6
  t.mock.timers.tick(8000)
  assert.deepEqual(events, ['stalled', 'playing'])
})

test('slow lookup survives one deadline and releases the last waiter', async t => {
  t.mock.timers.enable({apis:['setTimeout']})
  const pool = new Map()
  const pending = []
  const load = signal => new Promise(resolve => pending.push({signal,resolve}))
  const first = sharedLookup(pool, 'track', 100, load)
  const second = sharedLookup(pool, 'track', 300, load)
  await Promise.resolve()
  assert.equal(pending.length, 1)
  t.mock.timers.tick(100)
  assert.equal(await first, null)
  assert.equal(pending[0].signal.aborted, false)
  pending[0].resolve('ready')
  assert.equal(await second, 'ready')
  assert.equal(pool.size, 0)
  const stale = sharedLookup(pool, 'track', 100, load)
  await Promise.resolve()
  t.mock.timers.tick(100)
  assert.equal(await stale, null)
  assert.equal(pending[1].signal.aborted, true)
  const retry = sharedLookup(pool, 'track', 300, load)
  pending[1].resolve('late')
  await Promise.resolve()
  const other = sharedLookup(pool, 'other', 100, async () => 'other')
  assert.equal(await other, 'other')
  assert.equal(pool.size, 1)
  pending[2].resolve('fresh')
  assert.equal(await retry, 'fresh')
  assert.equal(pool.size, 0)
  await assert.rejects(sharedLookup(pool, 'bad', 100, async () => { throw Error('offline') }))
  assert.equal(pool.size, 0)
})

test('partial OS control support and stale callbacks cannot disrupt playback', () => {
  assert.equal(createWebMediaSession(null), null)
  const actions = new Map()
  let calls = 0
  const host = {
    setActionHandler(name, fn) {
      if (name === 'seekto' || (!fn && name === 'play')) throw Error('unsupported')
      actions.set(name, fn)
    },
    setPositionState(value) { this.position = value },
  }
  const session = createWebMediaSession(host, class {
    constructor(data) {
      if (data.artwork?.length) throw Error('bad cover')
      Object.assign(this, data)
    }
  })
  const stop = session.bind({ play: () => calls++, seekto() {}, pause() {} })
  actions.get('play')()
  stop()
  actions.get('play')()
  assert.equal(calls, 1)
  assert.equal(actions.get('pause'), null)
  session.metadata({ title: 'Test', cover: 'invalid' })
  assert.equal(host.metadata.title, 'Test')
  session.position(120, 90, 0)
  assert.deepEqual(host.position, {duration:90, position:90, playbackRate:1})
  session.position()
  assert.equal(host.position, undefined)
})

test('packaged API routes preserve media queries and leave external resources untouched', () => {
  const native = createApiResolver('https://api.example.test/')
  const path = proxyMedia('https://cdn.example.test/file?a=1&b=2')
  assert.equal(createApiResolver()(path), path)
  assert.equal(native(path), 'https://api.example.test/api/media?url=https%3A%2F%2Fcdn.example.test%2Ffile%3Fa%3D1%26b%3D2')
  assert.equal(native(native(path)), native(path))
  for (const resource of ['blob:x', '/assets/test.webp', 'https://example.test/api/x']) assert.equal(native(resource), resource)
  for (const bad of ['http://example.test', 'https://a:b@example.test', 'https://example.test/path', 'https://example.test?q=1']) assert.throws(() => createApiResolver(bad))
})

test('packaged audio lookup preflight only accepts configured origins', async () => {
  const handler = createYoutubeAudioHandler({origins:'https://localhost, null, *'})
  for (const origin of ['https://localhost','https://localhost.example.test','null','*']) {
    const headers = {}
    const res = {setHeader(key,value) { headers[key] = value }, end() {}}
    await handler({method:'OPTIONS',headers:{origin}}, res)
    const allowed = origin === 'https://localhost'
    assert.equal(res.statusCode, allowed ? 204 : 405)
    assert.equal(headers['Access-Control-Allow-Origin'], allowed ? origin : undefined)
  }
})

test('a lost duration cannot disable the stall check after validation', async t => {
  const {model, calls, tick, bridge} = await setup(t)
  model.duration = 0
  model.status = 3
  tick(16000)
  assert.deepEqual(calls,['waiting','stalled'])
  assert.equal(bridge.active,false)
})

test('a late preload cannot repopulate a signed-out session or replace a fresh result', async () => {
  let finish
  const start = () => preloadTrack({id:'pending'}, {resolve:()=>new Promise(resolve=>{finish=resolve})})
  const old = start()
  await Promise.resolve()
  clearPreloadSession()
  finish({youtubeVideoId:'old'})
  assert.equal(await old,null)
  assert.equal(getPreloadedTrack('pending'),null)
  const stale = start()
  await Promise.resolve()
  await preloadTrack({id:'pending',youtubeVideoId:'fresh'},{force:true})
  finish({youtubeVideoId:'stale'})
  await stale
  assert.equal(getPreloadedTrack('pending').youtubeVideoId,'fresh')
  for(let i=0;i<20;i++) await preloadTrack({id:String(i),youtubeVideoId:'fixture'})
  assert.equal(getPreloadedTrack('pending'),null)
  clearPreloadSession()
})

test('evicting a warmed track releases the media resource', async t => {
  const prior = globalThis.Audio
  t.after(()=>{clearPreloadSession(); if(prior)globalThis.Audio=prior;else delete globalThis.Audio})
  let released = false
  globalThis.Audio = class extends EventTarget {
    readyState=1
    duration=90
    pause() {}
    removeAttribute(){this.src=''}
    load(){if(!this.src)released=true}
  }
  await preloadTrack({id:'warm',streamUrl:'blob:local'})
  evictPreloadedTrack('warm')
  assert.equal(released,true)
})

test('hidden tab suspension does not exhaust a track or lose the next load', async t=>{
  const {model,calls,tick,bridge,events}=await setup(t)
  document.hidden=true
  model.status=2
  tick(32000)
  assert.equal(bridge.active,true)
  assert.equal(calls.filter(x=>x==='play').length,1)
  assert.equal(bridge.loadVideoById('next'),true)
  tick(32000)
  assert.equal(bridge.active,true)
  document.hidden=false
  events.onStateChange({data:1})
  model.time=2
  tick(250)
  assert.equal(bridge.ready,true)
  assert.ok(!calls.includes('stalled'))
})

test('native background wait survives suspension and still recovers a foreground stall',t=>{
  t.mock.timers.enable({apis:['setTimeout']})
  globalThis.document={hidden:true}
  t.after(()=>{delete globalThis.document})
  const results=[]
  const cancel=watchStall({currentTime:5,paused:false,ended:false},()=>true,result=>results.push(result))
  t.after(cancel)
  t.mock.timers.tick(32000)
  assert.deepEqual(results,[])
  document.hidden=false
  t.mock.timers.tick(8000)
  assert.deepEqual(results,['stalled'])
})

test('mix retains the other station when one provider call fails', async () => {
  const song = {id:'a', title:'Sunrise'}
  const tracks = await homeMix([1,2], async id => {
    if (id === 1) throw Error('offline')
    return [song, {...song,id:'copy'}]
  }, () => assert.fail('unexpected chart request'))
  assert.deepEqual(tracks,[song])
})

test('mix falls back to charts when stations contain only previews', async () => {
  const song = {id:'b',title:'Moonlight'}
  assert.deepEqual(await homeMix([1], async () => [{...song,preview:true}], async () => [song]), [song])
})

test('playlist actions preserve login intent, empty guard and saved order', () => {
  const playlist = { trackIds: Object.freeze(['a', 'b', 'c']) }
  const pending = [], starts = [], remembered = [], notices = []
  let guest = true
  const actions = createPlaylistActions({
    requireAuth: action => { if (guest) pending.push(action); return guest },
    library: { a: { id: 'a' } },
    rememberTrack: track => remembered.push(track.id),
    showToast: message => notices.push(message),
    playSoloQueue: (ids, index) => starts.push([ids, index]),
  })
  actions.playPlaylist(playlist)
  actions.shufflePlaylist(playlist)
  assert.deepEqual(pending, [{ type: 'playPlaylist', playlist }, { type: 'shufflePlaylist', playlist }])
  guest = false
  actions.shufflePlaylist({ trackIds: [] })
  assert.equal(starts.length, 0)
  assert.match(notices[0], /empty/)
  actions.playPlaylist(playlist)
  actions.shufflePlaylist(playlist)
  assert.deepEqual(remembered, ['a'])
  assert.deepEqual(starts[0], [playlist.trackIds, 0])
  assert.deepEqual([...starts[1][0]].sort(), playlist.trackIds)
  assert.notEqual(starts[1][0], playlist.trackIds)
})

test('solo shuffle and reorder keep the current song and preserve the natural queue', () => {
  const soloQueue = Object.freeze(['a', 'b', 'c'])
  let order = [], current = { solo: 1, room: 2 }, settings = { shuffleEnabled: false }
  const deps = {
    soloQueue, track: { id: 'b' }, shuffleSeedRef: { current: 0 },
    soloPlayOrderRef: { current: [] },
    setSettings: update => { settings = update(settings) },
    setSoloPlayOrder: next => { order = next },
    setCurrentByRoom: update => { current = update(current) },
    showToast: () => {},
  }
  createSoloQueueActions({ ...deps, inRoom: true }).toggleShuffleMode()
  assert.equal(deps.shuffleSeedRef.current, 0)
  createSoloQueueActions({ ...deps, ...settings }).toggleShuffleMode()
  assert.equal(settings.shuffleEnabled, true)
  assert.equal(order[current.solo], 'b')
  const actions = createSoloQueueActions({ ...deps, ...settings, soloPlaybackIds: order })
  actions.removeSoloQueueTrack(current.solo)
  const before = [...order]
  actions.reorderSoloQueue(1, 1)
  assert.deepEqual(order, [before[0], before[2], before[1]])
  actions.shuffleSoloQueue()
  assert.equal(order[current.solo], 'b')
  actions.toggleShuffleMode()
  assert.equal(settings.shuffleEnabled, false)
  assert.deepEqual(current, { solo: 1, room: 2 })
  assert.deepEqual(order, [])
})
