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
    getCurrentTime() { return model.time }
    getDuration() { return 180 }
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
