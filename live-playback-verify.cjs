// Unmocked catalog, resolver, media and official player; only local account/playlist data is seeded.
const {chromium}=require('playwright'),fs=require('node:fs'),{fixtureState}=require('./integrity-fixtures.cjs')
const BASE=process.env.ECHOSYNC_URL||'http://127.0.0.1:4173'
const deploymentHeaders=process.env.VERCEL_OIDC_TOKEN?{'x-vercel-trusted-oidc-idp-token':process.env.VERCEL_OIDC_TOKEN}:{}
const catalog=parameters=>fetch(BASE+'/api/ytmusic?'+new URLSearchParams(parameters),{headers:deploymentHeaders,redirect:'error'}).then(response=>response.json())
const targets=[['Pehli Dafa','Atif Aslam'],['Pehli Nazar Mein','Atif Aslam'],['Jeene Laga Hoon','Atif Aslam'],['Woh Lamhe Woh Baatein','Atif Aslam'],['Mahi Ve','Atif Aslam'],['Husn','Anuv Jain']].filter(([title])=>!process.env.ECHOSYNC_ONLY_SONG||title===process.env.ECHOSYNC_ONLY_SONG).slice(0,Number(process.env.ECHOSYNC_SONG_LIMIT)||6)
async function sample(page,track,oldSource){
 if(await page.getByTestId('audio-root').getAttribute('data-track-id')!==track.id)return null
 const native=await page.getByTestId('root-audio').evaluate((a,old)=>({valid:a.currentSrc!==old&&!a.paused&&!a.muted&&a.volume>0&&a.readyState>=2&&a.duration>=60,time:a.currentTime}),oldSource)
 if(native.valid)return{path:'audio',time:native.time}
 for(const frame of page.frames().filter(f=>/youtube.com\/embed/.test(f.url()))){const value=await frame.evaluate(ids=>{const p=document.querySelector('#movie_player'),id=p?.getVideoData?.()?.video_id,v=document.querySelector('video');return v&&ids.includes(id)&&!v.paused&&!v.muted&&v.volume>0&&v.readyState>=2&&v.duration>=60&&!document.querySelector('.ad-showing')?{path:'iframe',time:v.currentTime,videoId:id}:null},track.allowedIds).catch(()=>null);if(value)return value}
 return null
}
;(async()=>{
 const {sameRecording}=await import('./src/core/playbackCandidates.js'),tracks=[],rows=[]
 for(const [title,artist] of targets){
  const data=await catalog({action:'search',q:title+' '+artist,limit:'50'})
  const original=t=>t.isAtv && sameRecording({title,artist},t) && ! /sped|slowed|reverb|remix|lofi|lo-fi|live |jhankar|acoustic|8D|16D|trending|dance mix/i.test(t.title)
  let selected=(data.songs||[]).find(original)
  if(!selected){const official=await catalog({action:'alternatives',title,artist,duration:'0'});selected=(official.songs||[]).find(original)}
  if(!selected){rows.push({song:title,sustained:false,errors:['No matching official ATV catalog recording']});continue}
  const alternatives=await catalog({action:'alternatives',title:selected.title,artist:selected.artist,duration:String(selected.duration||0)})
  tracks.push({...selected,requestedTitle:title,atvIds:[selected.videoId,...(alternatives.songs||[]).filter(t=>t.isAtv).map(t=>t.videoId)],allowedIds:[...new Set([selected.videoId,...(alternatives.songs||[]).map(t=>t.videoId)])],id:'yt-'+selected.videoId,youtubeVideoId:selected.videoId,album:selected.album?.name||selected.album||'Single',streamUrl:null,previewUrl:null,status:'pending',needsHydration:true})
  console.log('CATALOG',JSON.stringify({requested:title,recording:selected.title,artist:selected.artist,videoId:selected.videoId,isAtv:selected.isAtv,candidates:alternatives.songs?.map(({videoId,isAtv,duration})=>({videoId,isAtv,duration}))}))
 }
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||'C:/Users/haryw/AppData/Local/ms-playwright/chromium-1234/chrome-win64/chrome.exe',args:['--mute-audio']})
 try{for(const width of [390,1440]){
  const storage=fixtureState();storage.origins[0].origin=BASE;storage.origins[0].localStorage=storage.origins[0].localStorage.filter(e=>!/library|stream_cache|daily_feed|playlists/.test(e.name));storage.origins[0].localStorage.push({name:'echosync.library.v1',value:JSON.stringify(Object.fromEntries(tracks.map(t=>[t.id,{savedAt:Date.now(),track:t}])))},{name:'echosync_playlists_v1',value:JSON.stringify({integrity:[{id:'live-benchmark',name:'Live playback benchmark',visibility:'public',trackIds:tracks.map(t=>t.id)}]})})
  const context=await browser.newContext({viewport:{width,height:width===390?844:900},storageState:storage})
  if(process.env.VERCEL_OIDC_TOKEN)await context.route('**/*',route=>{const headers={...route.request().headers()};delete headers['x-vercel-trusted-oidc-idp-token'];if(new URL(route.request().url()).origin===new URL(BASE).origin)Object.assign(headers,deploymentHeaders);return route.continue({headers})})
  await context.addInitScript(()=>{if(top!==self)return;window.__ECHOSYNC_SUPABASE__={url:'',key:''};window.__ytFailures=[];let callback;Object.defineProperty(window,'onYouTubeIframeAPIReady',{configurable:true,set(fn){callback=()=>{const Real=YT.Player;if(!Real.__echoProbe){const Wrapped=function(host,options){const original=options.events.onError;options.events.onError=event=>{window.__ytFailures.push({videoId:event.target?.getVideoData?.()?.video_id||options.videoId,code:event.data});original?.(event)};return new Real(host,options)};Wrapped.__echoProbe=true;YT.Player=Wrapped}fn()}},get(){return callback}})})
  const page=await context.newPage(),network=[];page.setDefaultNavigationTimeout(Number(process.env.ECHOSYNC_NAVIGATION_TIMEOUT)||30000)
  page.on('response',r=>{const u=new URL(r.url());if(u.pathname==='/api/media'&&/googlevideo\.com/.test(u.searchParams.get('url')||''))network.push({status:r.status(),at:Date.now()})})
  await page.goto(BASE+'/playlist/live-benchmark',{waitUntil:'domcontentloaded'});await page.getByRole('heading',{name:'Live playback benchmark',exact:true}).waitFor()
  for(const track of tracks){const row={width,song:track.requestedTitle,recording:track.title,artist:track.artist,videoId:track.videoId,isAtv:track.isAtv,path:'none',startMs:null,sustained:false,seconds:0,errors:[]},start=Date.now(),networkAt=network.length
   try{
    const oldSource=await page.getByTestId('root-audio').evaluate(a=>{a.pause();return a.currentSrc});await page.locator('.public-playlist').getByRole('button',{name:'Play '+track.title,exact:true}).click()
    let selected=false,runAt=0,previous=null,runPosition=0,lastAdvanceAt=0
    while(Date.now()-start<45000){const current=await page.getByTestId('audio-root').getAttribute('data-track-id');if(current===track.id)selected=true;else if(selected){row.errors.push('Auto-skipped requested recording');break}
     const media=await sample(page,track,oldSource),now=Date.now()
     if(media){if(row.startMs===null&&media.time>.1)row.startMs=now-start;const advanced=previous&&media.time>previous.time+.001&&now-previous.at<1500;if(advanced)lastAdvanceAt=now;if(!runAt||(previous&&(media.time<previous.time-.25||now-previous.at>=1500))||now-lastAdvanceAt>1000){runAt=now;runPosition=media.time;lastAdvanceAt=now}if(advanced&&media.time>=5.1&&now-runAt>=5000&&media.time-runPosition>=4.5){row.sustained=true;row.path=media.path;row.playedVideoId=media.videoId||track.videoId;row.playedIsAtv=track.atvIds.includes(row.playedVideoId);row.seconds=media.time;row.sustainedMs=now-runAt;break}previous={time:media.time,at:now};row.seconds=Math.max(row.seconds,media.time);row.path=media.path}else{runAt=0;previous=null}
     await new Promise(resolve=>setTimeout(resolve,100))
    }
    if(!row.sustained&&!row.errors.length)row.errors.push('No sustained >=5.1s playback within 45s')
    row.errorToasts=(await page.locator('.es-toast-message').allTextContents()).filter(t=>/unavailable|track blocked|playback failed|unable to play/i.test(t));if(row.errorToasts.length)row.errors.push('Playback error toast appeared')
   }catch(e){row.errors.push(e.message.split('\n')[0])}
   row.iframeFailures=await page.evaluate(()=>window.__ytFailures.splice(0)).catch(()=>[]);row.mediaResponses=network.slice(networkAt).map(({status,at})=>({status,ms:at-start}));rows.push(row);console.log('LIVE_SUSTAINED',JSON.stringify(row))
  }
  await context.close()
 }}finally{await browser.close();if(process.env.ECHOSYNC_LIVE_REPORT)fs.writeFileSync(process.env.ECHOSYNC_LIVE_REPORT,JSON.stringify({base:BASE,method:'Unmocked providers; selected recording only, >=60s duration, >=5.1s media position and >=5s continuous observed playback. OS output muted.',rows},null,2));console.log('LIVE_GATE',rows.filter(r=>r.sustained&&!r.errors.length).length+'/'+targets.length*2);if(rows.length!==targets.length*2||rows.some(r=>!r.sustained||r.errors.length))process.exitCode=1}
})().catch(e=>{console.error(e);process.exitCode=1})
