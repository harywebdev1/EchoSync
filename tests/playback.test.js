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
