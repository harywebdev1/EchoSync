const assert = require('node:assert/strict')
const { fixtureState, installFixtures } = require('./integrity-fixtures.cjs')

// Controlled API-boundary tests only. These are NOT live YouTube/audio measurements.
async function installOfficialPlayerDouble(context, { fail = false, seconds = 180, timeout = false, blockedIds = [], readyDelay = 0, shortNext = false } = {}) {
  await context.route('**/api/youtube-audio?*', async route => {
    if (timeout) await new Promise(resolve => setTimeout(resolve, 6000))
    await route.fulfill({status:502,contentType:'application/json',body:'{"error":"controlled direct-path failure"}'}).catch(()=>{})
  })
  await context.addInitScript(({fail,seconds,blockedIds,readyDelay,shortNext}) => {
    const library=JSON.parse(localStorage.getItem('echosync.library.v1'))
    for(const [id,entry] of Object.entries(library)) entry.track={...entry.track,streamUrl:null,previewUrl:null,preview:false,status:'pending',youtubeVideoId:(id.replace(/[^A-Za-z0-9_-]/g,'')+'XXXXXXXXXXX').slice(0,11)}
    if(blockedIds.length)library.chaleya.track.altVideoIds=['goodXXXXXXX']
    localStorage.setItem('echosync.library.v1',JSON.stringify(library))
    localStorage.removeItem('echosync_stream_cache_v4')
    window.__playerDouble=[]
    window.__sessionActions={}
    const set=navigator.mediaSession.setActionHandler.bind(navigator.mediaSession)
    navigator.mediaSession.setActionHandler=(action,handler)=>{window.__sessionActions[action]=handler;return set(action,handler)}
    window.YT={Player:class {
      constructor(host,options){
        this.options=options;this.time=0;this.total=seconds;this.status=-1;this.muted=true;this.volume=100
        this.frame=document.createElement('iframe');this.frame.src='about:blank';host.replaceWith(this.frame)
        window.__playerDouble.push(this)
        this.timer=setInterval(()=>{if(this.status===1){this.time+=.05;if(this.time>=this.total){this.status=0;window.__inEnded=true;this.options.events.onStateChange({data:0});window.__inEnded=false}}},50)
        setTimeout(()=>fail||blockedIds.includes(options.videoId)?options.events.onError({data:150}):options.events.onReady({target:this}),readyDelay)
      }
      playVideo(){if(this.status===1)return;if(this.time>=this.total)this.time=0;this.status=1;this.options.events.onStateChange({data:1})}
      // Mirror the official API's reusable-player load boundary; every existing
      // assertion still checks the selected video and advancing unmuted clock.
      loadVideoById(id){this.synchronousEndedLoad ||= Boolean(window.__inEnded);this.options.videoId=id;this.time=0;this.status=3;if(shortNext){this.options.events.onStateChange({data:3});setTimeout(()=>{this.total=30;this.playVideo()},350);return}setTimeout(()=>{if(fail||blockedIds.includes(id))this.options.events.onError({data:150});else this.playVideo()},0)}
      pauseVideo(){this.status=2}
      seekTo(time){this.time=time}
      mute(){this.muted=true}
      unMute(){this.muted=false}
      setVolume(volume){this.volume=volume}
      getCurrentTime(){return this.time}
      getDuration(){return this.total}
      getPlayerState(){return this.status}
      getPlaybackRate(){return 1}
      destroy(){clearInterval(this.timer);this.frame.remove()}
    }}
  },{fail,seconds,blockedIds,readyDelay,shortNext})
}
const playing = page => page.waitForFunction(()=>{const p=window.__playerDouble.at(-1);const id=document.querySelector('[data-testid=audio-root]').dataset.trackId;const videoId=id.startsWith('yt-')?id.slice(3):(id.replace(/[^A-Za-z0-9_-]/g,'')+'XXXXXXXXXXX').slice(0,11);return p?.options.videoId===videoId&&p.status===1&&!p.muted&&p.time>.1})

module.exports=async function verifyIframeFallback({browser,check,open}){
  await check('IFrame boundary: extraction failure preserves root audio, solo controls and Media Session',{},async page=>{
    await installOfficialPlayerDouble(page.context())
    await open(page)
    const root=await page.getByTestId('root-audio').elementHandle()
    await page.getByRole('button',{name:'Play Chaleya',exact:true}).first().click()
    await playing(page)
    assert.equal(await page.getByTestId('root-audio').evaluate((node,old)=>node===old,root),true)
    assert.equal(await page.getByTestId('root-audio').evaluate(node=>node.paused),true)
    assert.equal(await page.locator('.es-toast-message').filter({hasText:/unavailable|Playing "/}).count(),0)
    await page.evaluate(()=>window.__sessionActions.pause())
    await page.waitForFunction(()=>window.__playerDouble.at(-1).status===2)
    await page.evaluate(()=>{window.__sessionActions.play();window.__sessionActions.pause()})
    await page.waitForFunction(()=>window.__playerDouble.at(-1).status===2&&navigator.mediaSession.playbackState==='paused')
    await page.evaluate(()=>window.__sessionActions.seekto({seekTime:42}))
    assert.equal(await page.evaluate(()=>window.__playerDouble.at(-1).time),42)
    assert.equal(await page.evaluate(()=>window.__playerDouble.at(-1).status),2)
    await page.evaluate(()=>window.__sessionActions.play())
    await playing(page)
    const first=await page.getByTestId('audio-root').getAttribute('data-track-id')
    await page.evaluate(()=>window.__sessionActions.nexttrack())
    await page.waitForFunction(id=>document.querySelector('[data-testid=audio-root]').dataset.trackId!==id,first)
    await playing(page)
    await page.evaluate(()=>window.__sessionActions.previoustrack())
    await page.waitForFunction(id=>document.querySelector('[data-testid=audio-root]').dataset.trackId===id,first)
    await playing(page)
    await page.locator('.player-dock input[aria-label=Volume]').fill('0.3')
    await page.waitForFunction(()=>window.__playerDouble.at(-1).volume<=30)
    assert.ok(await page.evaluate(()=>navigator.mediaSession.metadata?.title))
    const instances=await page.evaluate(()=>window.__playerDouble.length)
    await page.evaluate(()=>window.__sessionActions.seekto({seekTime:120}))
    await page.waitForFunction(()=>window.__playerDouble.at(-1).time>120.2)
    await page.evaluate(()=>window.__sessionActions.seekto({seekTime:10}))
    await page.waitForFunction(()=>window.__playerDouble.at(-1).time>14.5&&window.__playerDouble.at(-1).status===1)
    assert.equal(await page.evaluate(()=>window.__playerDouble.length),instances,'Backward seek must not trigger a false stalled-player retry')
    await page.evaluate(()=>{const p=window.__playerDouble.at(-1);p.time=p.total-.01})
    await page.waitForFunction(id=>document.querySelector('[data-testid=audio-root]').dataset.trackId!==id,first)
    await playing(page)
  })
  await check('IFrame boundary: known video starts the official player without waiting for the stalled native probe',{},async page=>{
    await installOfficialPlayerDouble(page.context(),{timeout:true})
    await open(page)
    const start=Date.now()
    await page.getByRole('button',{name:'Play Chaleya',exact:true}).first().click()
    await playing(page)
    assert.ok(Date.now()-start<1200,'Known-video playback waited for the native probe instead of starting in parallel')
    assert.equal(await page.locator('.es-toast-message').filter({hasText:/unavailable/}).count(),0)
  })
  await check('IFrame boundary: exhausted sources stop quietly after one finite queue traversal',{},async page=>{
    await installOfficialPlayerDouble(page.context(),{fail:true})
    await page.addInitScript(()=>{const rooms=JSON.parse(localStorage.getItem('echosync_rooms_v3'));rooms[0].trackIds=['chaleya','excuses'];localStorage.setItem('echosync_rooms_v3',JSON.stringify(rooms))})
    await open(page);await page.getByRole('button',{name:/Integrity Room/}).first().click();await page.locator('.room-head').waitFor();await page.locator('.player-dock .dock-play').click()
    await page.waitForFunction(()=>window.__playerDouble.length>=2&&window.__playerDouble.at(-1).options.videoId==='excusesXXXX'&&window.__playerDouble.every(player=>player.status===2)).catch(async error=>{console.log('SKIP_DIAGNOSTIC',await page.evaluate(()=>({players:window.__playerDouble.map(p=>({id:p.options.videoId,status:p.status})),root:document.querySelector('[data-testid=audio-root]')?.dataset.trackId,rooms:JSON.parse(localStorage.getItem('echosync_rooms_v3')),snapshots:Object.keys(localStorage).filter(key=>/room.*state/i.test(key)).map(key=>[key,localStorage.getItem(key)])})));throw error})
    assert.equal(await page.locator('.es-toast-message').filter({hasText:/Audio stream unavailable/}).count(),0)
    assert.ok(await page.evaluate(()=>window.__playerDouble.length<=8),'Recovery must not loop through exhausted tracks')
    assert.equal(await page.getByTestId('root-audio').evaluate(node=>node.paused),true)
  })
  await check('IFrame boundary: blocked primary and alternate auto-skip to the next room track',{},async page=>{
    await installOfficialPlayerDouble(page.context(),{blockedIds:['chaleyaXXXX','goodXXXXXXX']})
    await page.addInitScript(()=>{const rooms=JSON.parse(localStorage.getItem('echosync_rooms_v3'));rooms[0].trackIds=['chaleya','excuses'];localStorage.setItem('echosync_rooms_v3',JSON.stringify(rooms))})
    await open(page);await page.getByRole('button',{name:/Integrity Room/}).first().click();await page.locator('.room-head').waitFor();await page.locator('.player-dock .dock-play').click()
    await page.waitForFunction(()=>{const p=window.__playerDouble.at(-1);return p?.options.videoId==='excusesXXXX'&&p.status===1&&!p.muted&&p.time>.1})
    assert.equal(await page.locator('.es-toast-message').filter({hasText:/Audio stream unavailable/}).count(),0)
  })
  await check('IFrame boundary: failed native URL cannot bounce back from the iframe recovery path',{},async page=>{
    await installOfficialPlayerDouble(page.context(),{blockedIds:['chaleyaXXXX','goodXXXXXXX'],readyDelay:400})
    let badRequests=0
    await page.context().route('**/api/youtube-audio?*',route=>new URL(route.request().url()).searchParams.get('videoId')==='chaleyaXXXX'?route.fulfill({contentType:'application/json',body:JSON.stringify({url:'https://aac.saavncdn.com/integrity/bad.wav?seconds=180',duration:180,mimeType:'audio/wav'})}):route.fallback())
    await page.context().route('**/*',route=>{const url=new URL(route.request().url());const media=url.pathname==='/api/media'&&url.searchParams.has('url')?new URL(url.searchParams.get('url')):url;if(media.pathname==='/integrity/bad.wav'){badRequests++;return route.fulfill({status:503,body:'controlled native source failure'})}return route.fallback()})
    await page.addInitScript(()=>{const rooms=JSON.parse(localStorage.getItem('echosync_rooms_v3'));rooms[0].trackIds=['chaleya','excuses'];localStorage.setItem('echosync_rooms_v3',JSON.stringify(rooms))})
    await page.addInitScript(()=>{const library=JSON.parse(localStorage.getItem('echosync.library.v1'));library.chaleya.track={...library.chaleya.track,streamUrl:'https://aac.saavncdn.com/integrity/bad.wav?seconds=180',status:'ready',needsHydration:false};localStorage.setItem('echosync.library.v1',JSON.stringify(library))})
    await open(page);await page.getByRole('button',{name:/Integrity Room/}).first().click();await page.locator('.room-head').waitFor();await page.locator('.player-dock .dock-play').click()
    await page.waitForFunction(()=>{const p=window.__playerDouble.at(-1);return p?.options.videoId==='excusesXXXX'&&p.status===1&&!p.muted&&p.time>.1})
    assert.ok(badRequests>0,'The native source must actually fail in this scenario')
    assert.equal(await page.locator('.es-toast-message').filter({hasText:/Audio stream unavailable/}).count(),0)
  })
  await check('IFrame boundary: error 150 retries a matching alternate before any error toast',{},async page=>{
    await installOfficialPlayerDouble(page.context(),{blockedIds:['chaleyaXXXX']})
    await open(page)
    await page.getByRole('button',{name:'Play Chaleya',exact:true}).first().click()
    await page.waitForFunction(()=>{const p=window.__playerDouble.at(-1);return p?.options.videoId==='goodXXXXXXX'&&p.status===1&&!p.muted&&p.time>.1})
    assert.equal(await page.locator('.es-toast-message').filter({hasText:/unavailable/}).count(),0)
  })
  await check('IFrame boundary: slow handshake gets its own deadline before the advancing-clock watchdog',{},async page=>{
    await installOfficialPlayerDouble(page.context(),{readyDelay:4200})
    await open(page);await page.getByRole('button',{name:'Play Chaleya',exact:true}).first().click();await playing(page)
    assert.equal(await page.locator('.es-toast-message').filter({hasText:/unavailable/}).count(),0)
  })
  await check('IFrame boundary: reused player validates the next media before unmuting',{},async page=>{
    await installOfficialPlayerDouble(page.context(),{shortNext:true})
    await page.addInitScript(()=>{const rooms=JSON.parse(localStorage.getItem('echosync_rooms_v3'));rooms[0].trackIds=['chaleya','excuses'];localStorage.setItem('echosync_rooms_v3',JSON.stringify(rooms))})
    await open(page);await page.getByRole('button',{name:/Integrity Room/}).first().click();await page.locator('.room-head').waitFor()
    await page.locator('.player-dock .dock-play').click();await playing(page)
    await page.evaluate(()=>{const player=window.__playerDouble.at(-1);player.time=player.total-.01})
    await page.locator('.es-toast-message').filter({hasText:'Track blocked'}).waitFor().catch(async error=>{console.log('NEXT_DURATION',await page.evaluate(()=>({players:window.__playerDouble.map(p=>({id:p.options.videoId,total:p.total,time:p.time,status:p.status,muted:p.muted})),track:document.querySelector('[data-testid=audio-root]').dataset.trackId})));throw error})
    assert.equal(await page.evaluate(()=>window.__playerDouble.length),1)
    assert.equal(await page.evaluate(()=>window.__playerDouble[0].muted),true)
  })
  await check('IFrame boundary: actual 30s duration is blocked before unmuting',{},async page=>{
    await installOfficialPlayerDouble(page.context(),{seconds:30})
    await open(page)
    await page.getByRole('button',{name:'Play Chaleya',exact:true}).first().click()
    await page.locator('.es-toast-message').filter({hasText:'Track blocked'}).waitFor()
    assert.equal(await page.evaluate(()=>window.__playerDouble.every(player=>player.muted)),true)
  })
  await check('IFrame boundary: Room pause, play, seek, next and previous converge in two contexts',{roomPeer:true},async admin=>{
    const context=await browser.newContext({viewport:{width:1440,height:900},storageState:fixtureState({roomPeer:true,activeUser:'peer'})})
    await installFixtures(context)
    const member=await context.newPage(), pages=[admin,member]
    try{
      for(const page of pages){
        await installOfficialPlayerDouble(page.context())
        await page.exposeBinding('__relayIframeRoom',async({page:source},data)=>{for(const peer of pages)if(peer!==source&&!peer.isClosed())await peer.evaluate(data=>{for(const channel of window.__iframeChannels||[])channel.onmessage?.({data})},data)})
        await page.addInitScript(()=>{
          const Native=BroadcastChannel;window.__iframeChannels=[]
          window.BroadcastChannel=class{
            constructor(name){this.name=name;if(name!=='echosync-room-sync'){this.native=new Native(name);this.native.onmessage=e=>this.onmessage?.(e)}else window.__iframeChannels.push(this)}
            postMessage(data){if(this.native)this.native.postMessage(data);else window.__relayIframeRoom(data)}
            close(){this.native?.close();window.__iframeChannels=window.__iframeChannels.filter(c=>c!==this)}
          }
        })
        await open(page)
        await page.getByRole('button',{name:/Integrity Room/}).first().click()
        await page.locator('.room-head').waitFor()
      }
      await admin.locator('.player-dock .dock-play').click()
      await playing(admin);await playing(member)
      await admin.locator('.player-dock .dock-play').click()
      for(const page of pages)await page.waitForFunction(()=>window.__playerDouble.at(-1).status===2)
      await admin.evaluate(()=>window.__sessionActions.seekto({seekTime:40}))
      for(const page of pages)await page.waitForFunction(()=>Math.abs(window.__playerDouble.at(-1).time-40)<.3)
      assert.equal(await member.evaluate(()=>window.__playerDouble.at(-1).status),2)
      await admin.locator('.player-dock .dock-play').click()
      for(const page of pages)await playing(page)
      const first=await admin.getByTestId('audio-root').getAttribute('data-track-id')
      await admin.locator('.player-dock [aria-label="Next track"]').click()
      for(const page of pages){await page.waitForFunction(id=>document.querySelector('[data-testid=audio-root]').dataset.trackId!==id,first);await playing(page)}
      await admin.locator('.player-dock [aria-label="Previous track"]').click()
      for(const page of pages){await page.waitForFunction(id=>document.querySelector('[data-testid=audio-root]').dataset.trackId===id,first);await playing(page)}
      await admin.evaluate(()=>{const p=window.__playerDouble.at(-1);p.time=p.total-.01})
      for(const page of pages){await page.waitForFunction(id=>document.querySelector('[data-testid=audio-root]').dataset.trackId!==id,first);await playing(page)}
    }finally{await context.close()}
  })
}
