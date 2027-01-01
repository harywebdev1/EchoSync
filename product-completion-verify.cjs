const assert=require('node:assert/strict');
module.exports=async({check,open})=>{
 await check('Completion: delayed Sidebar and PlayerDock chunks do not shift the shell',{},async page=>{
  await page.route('**/*',async route=>{if(/Sidebar(?:-|\.jsx)|PlayerDock(?:-|\.jsx)/.test(route.request().url()))await new Promise(resolve=>setTimeout(resolve,700));return route.fallback()})
  await page.addInitScript(()=>{window.__shellShifts=[];new PerformanceObserver(list=>{for(const entry of list.getEntries())if(!entry.hadRecentInput)window.__shellShifts.push({value:entry.value,shell:entry.sources?.some(source=>source.node?.matches?.('.stage,.stage-bar,.stage-scroll'))})}).observe({type:'layout-shift',buffered:true})})
  for(const width of [390,1440]){await page.setViewportSize({width,height:width===390?844:900});await page.goto(process.env.ECHOSYNC_URL||'http://127.0.0.1:5173',{waitUntil:'domcontentloaded'});await page.locator('.stage').waitFor();const before=await page.locator('.stage').boundingBox();await page.locator('.sidebar').waitFor({state:'attached'});await page.locator('.player-dock').waitFor({state:'attached'});const after=await page.locator('.stage').boundingBox();for(const key of ['x','y','width','height'])assert.ok(Math.abs(before[key]-after[key])<.5,JSON.stringify({before,after}));const shifts=await page.evaluate(()=>window.__shellShifts);console.log('Lazy shell layout shifts',width,JSON.stringify(shifts));assert.equal(shifts.filter(entry=>entry.shell).length,0)}
 })

 await check('Completion: mobile Room Chat swap, background navigation, Home confirmation and explicit leave',{roomPeer:true},async page=>{
  await page.setViewportSize({width:390,height:844});await open(page);const root=await page.getByTestId('root-audio').elementHandle();await page.locator('.mobile-nav').getByRole('button',{name:'Rooms',exact:true}).click();await page.locator('.room-card').filter({hasText:'Integrity Room'}).click();await page.locator('.room-head').waitFor();await page.getByRole('button',{name:/Chat & Voice/}).click().catch(()=>{});await page.locator('.social:not(.lounge-drawer) .social-close').click().catch(()=>{});
  await page.locator('.mobile-nav').getByRole('button',{name:'Room chat',exact:true}).waitFor();await page.locator('.mini-play').click();await page.waitForFunction(()=>!document.querySelector('[data-testid=root-audio]').paused);await page.locator('.mobile-nav').getByRole('button',{name:/Library/}).click();await page.locator('.library-view').waitFor();assert.equal(await page.getByTestId('root-audio').evaluate(a=>a.paused),false);await page.getByRole('button',{name:/Return to Room/}).click();await page.locator('.room-head').waitFor();await page.locator('.mobile-nav').getByRole('button',{name:'Home',exact:true}).click();await page.getByRole('button',{name:'Keep Room in Background',exact:true}).click();await page.getByRole('button',{name:/Return to Room/}).waitFor();assert.equal(await page.getByTestId('root-audio').evaluate((a,old)=>a===old,root),true);assert.equal(await page.getByTestId('root-audio').evaluate(a=>a.paused),false);await page.getByRole('button',{name:/Return to Room/}).click();await page.getByRole('button',{name:'Leave',exact:true}).click();await page.getByRole('button',{name:'Leave Room',exact:true}).click();await page.locator('.mobile-nav').getByRole('button',{name:'Public lounge',exact:true}).waitFor();
 });
 await check('Completion: chat ticks use membership and peer read events; closed chat notifies; DJ requests approve',{roomPeer:true},async page=>{
  await page.addInitScript(()=>{const rooms=JSON.parse(localStorage.getItem('echosync_rooms_v3'));rooms[0].members=['integrity'];rooms[0].roles={integrity:'admin'};localStorage.setItem('echosync_rooms_v3',JSON.stringify(rooms))});await open(page);await open.room(page);const panel=page.locator('.social:not(.lounge-drawer)');await panel.locator('input[placeholder^="Message the room"]').fill('Receipt verification');await panel.getByRole('button',{name:'Send message',exact:true}).click();const bubble=panel.locator('.msg-row.mine .bubble').filter({hasText:'Receipt verification'});await bubble.getByLabel('Sent',{exact:true}).waitFor();
  await page.evaluate(()=>{window.__completionPeer=new BroadcastChannel('echosync-room-sync');const room=JSON.parse(localStorage.getItem('echosync_rooms_v3'))[0];room.members=['integrity','peer'];room.roles.peer='listener';window.__completionPeer.postMessage({type:'room-updated',sender:'completion-peer',room,stateVersion:Date.now()+1,lastActorId:'integrity'})});await bubble.getByLabel('Delivered',{exact:true}).waitFor();await page.evaluate(()=>window.__completionPeer.postMessage({type:'CHAT_READ',receipt:true,roomId:'integrity-room',userId:'peer',readAt:Date.now(),sender:'completion-peer'}));await bubble.getByLabel('Seen',{exact:true}).waitFor();assert.equal(await bubble.getByLabel('Seen',{exact:true}).evaluate(node=>getComputedStyle(node).color),'rgb(56, 189, 248)');
  await panel.getByRole('button',{name:'Close panel',exact:true}).click();await page.evaluate(()=>window.__completionPeer.postMessage({type:'chat',roomId:'integrity-room',sender:'completion-peer',message:{id:'completion-message',author:'peer',authorHandle:'peer',text:'Open this room message',createdAt:Date.now(),time:'12:00'}}));await page.getByRole('button',{name:'Open Chat',exact:true}).waitFor();await page.getByRole('button',{name:'Open Chat',exact:true}).click();await panel.getByText('Open this room message',{exact:true}).waitFor();
  await page.evaluate(()=>window.__completionPeer.postMessage({type:'ROLE_REQUEST',roomId:'integrity-room',sender:'completion-peer',request:{id:'completion-decline',userId:'peer',requested:'dj',at:Date.now()}}));await page.getByRole('button',{name:'✕ Dismiss',exact:true}).click();await page.waitForFunction(()=>!JSON.parse(localStorage.getItem('echosync_rooms_v3'))[0].requests.some(item=>item.id==='completion-decline'));
  await page.evaluate(()=>window.__completionPeer.postMessage({type:'ROLE_REQUEST',roomId:'integrity-room',sender:'completion-peer',request:{id:'completion-request',userId:'peer',requested:'dj',at:Date.now()}}));await page.getByRole('button',{name:'✓ Make DJ',exact:true}).waitFor();await page.getByRole('button',{name:'Notifications',exact:true}).click();await page.locator('.side-activity article').first().getByRole('button',{name:'✓ Make DJ',exact:true}).click();await page.waitForFunction(()=>JSON.parse(localStorage.getItem('echosync_rooms_v3'))[0].roles.peer==='dj');await page.evaluate(()=>window.__completionPeer.close());
 });
 await check('Completion: public playlist deep link renders, plays its collection and saves a copy',{},async page=>{
  await page.addInitScript(()=>localStorage.setItem('echosync_playlists_v1',JSON.stringify({integrity:[{id:'shared-fixture',name:'Shared collection',visibility:'public',trackIds:['chaleya','excuses']}]})));await open(page);await page.goto((process.env.ECHOSYNC_URL||'http://127.0.0.1:5173')+'/playlist/shared-fixture',{waitUntil:'domcontentloaded'});await page.getByRole('heading',{name:'Shared collection',exact:true}).waitFor();await page.getByRole('button',{name:'▶ Play Playlist',exact:true}).click();await page.waitForFunction(()=>!document.querySelector('[data-testid=root-audio]').paused);await page.getByRole('button',{name:'+ Save to Library',exact:true}).click();await page.getByText('Playlist saved to your library',{exact:true}).waitFor();
 });

 for(const width of [390,1440]) await check('Stability: '+width+' autocomplete, search entities and reload-safe album/watch routes',{},async page=>{
  await page.setViewportSize({width,height:width===390?844:900})
  const song={videoId:'chaleyaXXXX',title:'Chaleya',artist:'Arijit Singh',artists:[{name:'Arijit Singh',browseId:'UCfixture001'}],duration:180,cover:'https://i.ytimg.com/vi/chaleyaXXXX/hqdefault.jpg'}
  await page.route('**/api/ytmusic?*',route=>{
    const url=new URL(route.request().url()),action=url.searchParams.get('action')
    if(action==='charts')return route.fallback()
    const payload=action==='suggestions'?{suggestions:['Chaleya song','Chaleya Arijit Singh']}:action==='search'?{songs:[song],artists:[{name:'Arijit Singh',browseId:'UCfixture001'}],albums:[{name:'Fixture Album',browseId:'MPREfixture001'}],playlists:[{name:'Fixture Mix',browseId:'VLPLfixture001'}]}:action==='track'?{songs:[song]}:action==='album'||action==='playlist'?{name:'Fixture Mix',songs:[song]}:{songs:[]}
    return route.fulfill({contentType:'application/json',body:JSON.stringify(payload)})
  })
  await open(page)
  const root=await page.getByTestId('root-audio').elementHandle()
  await page.keyboard.press('Control+k')
  await page.locator('.canonical-search input').fill('Chaleya')
  await page.getByRole('button',{name:'Chaleya song',exact:true}).waitFor()
  assert.equal(await page.locator('.search-top-result').count(),0,'Typing must remain in autocomplete mode')
  await page.locator('.canonical-search input').press('ArrowDown');await page.locator('.canonical-search input').press('Enter')
  assert.equal(await page.locator('.canonical-search input').inputValue(),'Chaleya song')
  for(const label of ['All','Songs','Artists','Albums','Playlists'])assert.equal(await page.getByRole('tab',{name:label,exact:true}).count(),1)
  await page.locator('.search-top-result').waitFor();await page.getByRole('button',{name:'Radio',exact:true}).waitFor()
  await page.locator('.canonical-search input').click();await page.getByRole('button',{name:'Remove Chaleya song from recent searches',exact:true}).click()
  assert.equal(await page.getByRole('button',{name:'Remove Chaleya song from recent searches',exact:true}).count(),0)
  await page.locator('.canonical-search input').press('Enter');await page.locator('.search-top-result').waitFor()
  await page.getByRole('tab',{name:'Albums',exact:true}).click()
  await page.getByRole('button',{name:'Fixture Album',exact:false}).click()
  await page.waitForURL('**/album/fixture-album?id=MPREfixture001');await page.getByRole('button',{name:'Play Album',exact:true}).waitFor()
  assert.equal(await root.evaluate(node=>node===document.querySelector('[data-testid=root-audio]')),true)
  await page.reload({waitUntil:'domcontentloaded'});await page.getByRole('button',{name:'Play Album',exact:true}).click();await page.waitForFunction(()=>!document.querySelector('[data-testid=root-audio]').paused)
  await page.goto((process.env.ECHOSYNC_URL||'http://127.0.0.1:5173')+'/watch?v=chaleyaXXXX',{waitUntil:'domcontentloaded'});await page.getByTestId('root-audio').waitFor({state:'attached'});await page.waitForFunction(()=>!document.querySelector('[data-testid=root-audio]').paused)
  assert.equal(await page.locator('h1').filter({hasText:'Chaleya'}).count(),1)
 })

 for(const width of [390,1440])await check('Stability: '+width+' radio/chart Quick Picks exclude nursery music and page visibly',{},async page=>{
  await page.setViewportSize({width,height:width===390?844:900})
  const requests=[]
  await page.route('**/api/ytmusic?*',route=>{
    const url=new URL(route.request().url()),action=url.searchParams.get('action');requests.push({action,id:url.searchParams.get('videoId')})
    if(!['charts','radio'].includes(action))return route.fallback()
    const seed=url.searchParams.get('videoId') || 'chart'
    const songs=[{videoId:'chaleyaXXXX',title:'Chaleya',artist:'Arijit Singh',duration:180},...Array.from({length:24},(_,index)=>({videoId:'feed'+String(index).padStart(7,'0'),title:seed+' Fresh '+index,artist:'Regional Musician',duration:180})),{videoId:'kids0000001',title:'Baby Shark',artist:'Cocomelon',duration:180}]
    return route.fulfill({contentType:'application/json',body:JSON.stringify({songs})})
  })
  await open(page);await page.locator('.quick-card').filter({hasText:'Fresh'}).first().waitFor()
  assert.equal(await page.locator('.quick-card').filter({hasText:/Baby Shark|Cocomelon/}).count(),0)
  for(const label of ['Next Quick picks page','Previous Quick picks page'])assert.equal(await page.getByRole('button',{name:label,exact:true}).evaluate(node=>getComputedStyle(node).opacity),'1')
  await page.getByRole('button',{name:'Previous Quick picks page',exact:true}).click()
  await page.waitForFunction(()=>{const el=document.querySelector('.quick-grid');return el.scrollLeft>100 && el.scrollWidth-el.clientWidth-el.scrollLeft<3})
  await page.getByRole('button',{name:'Next Quick picks page',exact:true}).click()
  await page.waitForFunction(()=>document.querySelector('.quick-grid').scrollLeft<3)
  await page.getByRole('button',{name:'Next Quick picks page',exact:true}).click();await page.waitForFunction(()=>document.querySelector('.quick-grid').scrollLeft>100)
  const before=await page.locator('.quick-card').first().getAttribute('data-track-id')
  await page.getByRole('button',{name:'Refresh Home recommendations',exact:true}).click()
  await page.waitForFunction(id=>document.querySelector('.quick-card')?.dataset.trackId!==id,before)
  const target=await page.locator('.quick-card').first().getAttribute('data-track-id')
  await page.locator('.quick-card').first().getByRole('button',{name:/^Play /}).click()
  await page.waitForFunction(()=>!document.querySelector('[data-testid=root-audio]').paused)
  await page.waitForFunction(seed=>[...document.querySelectorAll('.quick-card')].some(node=>node.textContent.includes(seed)),target.replace(/^yt-/,''))
  assert.ok(requests.some(item=>item.action==='radio'&&item.id===target.replace(/^yt-/,'')))
  assert.equal(await page.locator('.quick-card').filter({hasText:/Baby Shark|Cocomelon/}).count(),0)
 })
};
