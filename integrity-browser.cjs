const { chromium } = require('playwright')
const assert = require('node:assert/strict')
const { fixtureState, installFixtures } = require('./integrity-fixtures.cjs')
const APP_URL = process.env.ECHOSYNC_URL || 'http://127.0.0.1:5173'
const CHROME_PATH = process.env.CHROME_PATH || (require('node:fs').existsSync('C:/Program Files/Google/Chrome/Application/chrome.exe') ? 'C:/Program Files/Google/Chrome/Application/chrome.exe' : undefined)
let passed = 0, failed = 0, caseIndex = 0

;(async () => {
  const browser = await chromium.launch({ headless: true, executablePath: CHROME_PATH, args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--mute-audio'] })
  const completed = new Set(JSON.parse(process.env.ECHOSYNC_COMPLETED || '[]'))
  async function check(name, options, test) {
    if (completed.has(name)) return
    const filter = process.env.ECHOSYNC_CASE
    if (filter && !name.includes(filter)) return
    if (caseIndex++ % Number(process.env.ECHOSYNC_SHARDS || 1) !== Number(process.env.ECHOSYNC_SHARD || 0)) return
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, storageState: fixtureState(options), permissions: ['microphone'] })
    context.setDefaultTimeout(20000)
    context.setDefaultNavigationTimeout(Number(process.env.ECHOSYNC_NAVIGATION_TIMEOUT) || 20000)
    await installFixtures(context)
    const page = await context.newPage()
    const errors = []
    const consoleErrors=[]
    page.on('console',message=>{if(message.type()==='error')consoleErrors.push(message.text())})
    page.on('pageerror', error => errors.push(error.message))
    try {
      await test(page)
      assert.deepEqual(errors, [])
      passed++
      console.log(`PASS ${name}`)
    } catch (error) {
      if (errors.length) console.error('Application page errors:', errors)
      if(consoleErrors.length)console.error('Browser console:',consoleErrors)
      console.error(await page.evaluate(() => ({ audio: [...document.querySelectorAll('audio')].map(a => ({ duration: a.duration, paused: a.paused, readyState: a.readyState, error: a.error?.code })), alerts: [...document.querySelectorAll('[role=alert], .toast')].map(e => e.textContent) })).catch(error => ({diagnosticError:error.message})))
      if (!process.env.ECHOSYNC_COLLECT) throw error
      console.error('FAIL', name, error.message.slice(0,700), error.stack.split('\n').find(line=>line.includes('.cjs:')))
      failed++
    } finally { await context.close() }
  }
  async function open(page) {
    await page.goto(APP_URL, { waitUntil: 'domcontentloaded' })
    await page.locator('.stage').waitFor({ state: 'visible' })
    await page.locator('.boot').waitFor({state:'detached'})
    await page.getByRole('button', { name: 'Play Chaleya', exact: true }).first().waitFor()
  }
  open.room = async page => {
    const mobile = await page.locator('.mobile-bottom-bar').isVisible()
    if (mobile) await page.locator('.mobile-bottom-bar [aria-label="Rooms"]').click()
    else await page.locator('.studio-rail').getByRole('button',{name:'Listening rooms',exact:true}).first().click()
    await page.locator('.room-card').filter({hasText:'Integrity Room'}).first().click()
    await page.locator('.room-head').waitFor()
  }
  try {
  async function monitorPings(page) {
    await page.addInitScript(()=>{
      window.__pings=0
      const start=OscillatorNode.prototype.start
      OscillatorNode.prototype.start=function(...args) {
        window.__pings++
        return start.apply(this,args)
      }
    })
  }
  async function checkBubbleMenu(page,copy) {
    const bubble=copy.locator('xpath=ancestor-or-self::*[contains(concat(" ",normalize-space(@class)," ")," msg-row ")][1]')
    const trigger=bubble.locator('.message-chevron')
    await bubble.hover()
    await trigger.click()
    const menu=page.getByRole('menu',{name:'Message actions'})
    const reply=menu.getByRole('menuitem',{name:'Reply'})
    await reply.hover()
    await page.waitForTimeout(400)
    const bounds=await bubble.locator('xpath=ancestor::*[contains(@class,"chat-body")][1]').boundingBox()
    const box=await menu.boundingBox()
    assert.ok(box.x>=bounds.x-1 && box.x+box.width<=bounds.x+bounds.width+1)
    for(const item of [reply,menu.getByRole('menuitem',{name:'View channel'})]){
      assert.equal(await item.evaluate(el=>getComputedStyle(el).color),await menu.evaluate(el=>getComputedStyle(el).color))
    }
    await page.keyboard.press('Escape')
    await menu.waitFor({state:'detached'})
    if(page.viewportSize().width<600){
      const cdp=await page.context().newCDPSession(page)
      const b=await bubble.locator('.message-copy').first().boundingBox()
      const touch=(type,dx)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x:b.x+10+dx,y:b.y+10}]})
      await touch('touchStart',0)
      await touch('touchMove',68)
      await touch('touchEnd',68)
      await page.getByLabel('Cancel reply',{exact:true}).filter({visible:true}).first().click({timeout:3000})
      await cdp.detach()
    }
  }
  await check('Phase 22 recording gestures',{},async page=>{
    await page.setViewportSize({width:390,height:800})
    await open(page)
    await page.getByTestId('lounge-mobile-btn').click()
    const panel=page.getByTestId('lounge-drawer')
    const mic=panel.getByTestId('lounge-voice-btn')
    await mic.hover()
    const cdp=await page.context().newCDPSession(page)
    const b=await mic.boundingBox()
    const touch=(type,x,y)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x:b.x+10+x,y:b.y+10+y}]})
    await touch('touchStart',0,0)
    await panel.locator('.recording-console').waitFor({timeout:2500})
    await touch('touchMove',0,-70)
    await touch('touchEnd',0,0)
    await panel.getByText('Cancel',{exact:true}).click({timeout:2500})
    await mic.hover()
    await touch('touchStart',0,0)
    await panel.locator('.recording-console').waitFor({timeout:2500})
    await touch('touchMove',-90,0)
    await touch('touchEnd',0,0)
    await mic.waitFor({timeout:2500})
    assert.equal(await panel.locator('.voice-note-bubble').count(),0)
  })
  for(const width of [390,1440]) await check('Phase 24 room invites and resync '+width,{roomPeer:true},async page=>{
    await page.setViewportSize({width,height:800})
    await page.addInitScript(()=>{
      Object.defineProperty(navigator,'clipboard',{value:{writeText:async()=>{throw Error('Denied')}}})
      const send=BroadcastChannel.prototype.postMessage
      window.syncRequests=[]
      BroadcastChannel.prototype.postMessage=function(data){
        if(data.type==='join-sync-request')window.syncRequests.push(data.roomId)
        return send.call(this,data)
      }
    })
    await open(page)
    await open.room(page)
    page.setDefaultTimeout(4500)
    await page.locator('.room-head').getByRole('button',{name:'Invite',exact:true}).click()
    await page.locator('.invite-link-btn').click()
    const field=page.locator('.manual-invite input')
    const code=await page.locator('.invite-code strong').innerText()
    if(await field.inputValue()!==new URL('/room/'+encodeURIComponent(code),page.url()).href)throw Error('Invite route')
    await page.locator('.invite-code').click()
    if(await field.inputValue()!==code || await page.locator('.invite-code-row .copied').count())throw Error('False copy receipt')
    const rect=await field.boundingBox()
    if(rect.x<0 || rect.x+rect.width>width)throw Error('Invite overflow')
    await page.getByLabel('Close members').click()
    await page.evaluate(()=>{
      const peer=new BroadcastChannel('echosync-room-sync')
      for(const [id,userId,requested] of [['a','peer','admin'],['b','missing','dj'],['c','peer','dj'],['d','peer','dj']]){
        peer.postMessage({type:'ROLE_REQUEST',roomId:'integrity-room',sender:'test-peer',request:{id,userId,requested,at:Date.now()}})
      }
      peer.close()
    })
    await page.locator('.room-head').getByRole('button',{name:'Invite',exact:true}).click()
    await page.locator('.request-approve').click()
    await page.locator('.request-approve').waitFor({state:'detached'})
    await page.getByLabel('Close members').click()
    const before=await page.evaluate(()=>window.syncRequests.length)
    await page.getByRole('button',{name:'Resync',exact:true}).first().click()
    await page.waitForFunction(n=>window.syncRequests.length>n,before,{timeout:3000})
  })
  for(const width of [390,1440]) await check('Phase 22 message tools '+width,{roomPeer:true},async page=>{
    await page.setViewportSize({width,height:800})
    await open(page)
    await open.room(page)
    page.setDefaultTimeout(4500)
    const room=page.locator('.social:not(.lounge-drawer,.solo-queue-drawer)').first()
    if(!await room.isVisible())await page.getByRole('button',{name:'Room chat',exact:true}).filter({visible:true}).first().click()
    const input=room.locator('.composer-input input')
    await input.fill('Draft for testing')
    await input.press('Enter')
    const menu=name=>page.getByRole('menuitem',{name,exact:true})
    const dialog=page.locator('.chat-tools')
    const edit=async(panel,original,next)=>{
      const bubble=panel.locator('.bubble').filter({hasText:original}).last()
      await bubble.hover()
      await bubble.locator('.message-chevron').click()
      await menu('Edit').click()
      await dialog.getByLabel('Message text').fill(next)
      await dialog.getByText('Save changes').click()
      await panel.getByText(next,{exact:true}).last().waitFor()
      await panel.getByLabel('Search chat').click()
      await dialog.getByLabel('Find messages').fill(next)
      await dialog.getByLabel('Mute chat',{exact:true}).click()
      await dialog.getByLabel('Unmute chat').click()
      assert.ok(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth+1))
      await dialog.locator('.chat-results button').first().click()
    }
    await edit(room,'Draft for testing','Edited fixture')
    const row=room.locator('.bubble').filter({hasText:'Edited fixture'}).last()
    await row.hover()
    await row.locator('.message-chevron').click()
    await menu('Forward').click()
    await dialog.getByText(/visible to everyone/).waitFor()
    await dialog.getByRole('button',{name:'Forward',exact:true}).click()
    await dialog.waitFor({state:'detached'})
    await room.locator('.social-tabs button').filter({hasText:/Lounge/}).first().click()
    await edit(page.getByTestId('lounge-drawer'),'Edited fixture','Forwarded fixture')
  })
  await check('Phase 21 scroll and mute',{roomPeer:true},async page=>{
    await monitorPings(page)
    await page.setViewportSize({width:390,height:800})
    await open(page)
    await page.getByRole('button',{name:'Notifications',exact:true}).filter({visible:true}).click()
    await page.getByRole('button',{name:'Room & mention sounds'}).click()
    await page.getByRole('button',{name:'Close notifications'}).click()
    await page.getByTestId('lounge-mobile-btn').click()
    const panel=page.getByTestId('lounge-drawer')
    const body=panel.locator('.chat-body')
    await body.waitFor()
    const send=n=>page.evaluate(n=>{
      const peer=new BroadcastChannel('echosync-room-sync')
      for(let i=0;i<n;i++)peer.postMessage({type:'lounge-message',sender:'test-peer',message:{id:'batch-'+n+'-'+i,author:'peer',authorHandle:'peer',text:'New note '+n+'-'+i+' @integrity',createdAt:Date.now()+i,time:'12:00',reactions:[]}})
      setTimeout(()=>peer.close(),100)
    },n)
    await send(25)
    await panel.locator('[data-lounge-id="batch-25-24"]').waitFor({timeout:3500})
    await body.evaluate(el=>{el.scrollTop=0})
    const jump=panel.getByLabel('Jump to latest message')
    await jump.waitFor({timeout:3000})
    await send(1)
    await jump.getByText('1',{exact:true}).waitFor({timeout:3000})
    assert.equal(await body.evaluate(el=>el.scrollTop),0)
    await jump.click({timeout:3000})
    await jump.waitFor({state:'hidden',timeout:2500})
    assert.ok(await body.evaluate(el=>el.scrollHeight-el.scrollTop-el.clientHeight<3))
    assert.equal(await page.evaluate(()=>window.__pings),0)
    const last=panel.locator('[data-lounge-id="batch-1-0"] .message-copy')
    const b=await last.boundingBox()
    const cdp=await page.context().newCDPSession(page)
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:b.x+8,y:b.y+8}]})
    await page.getByRole('menuitem',{name:'Copy',exact:true}).waitFor({timeout:1800})
    await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
    await page.keyboard.press('Escape')
  })
  for(const width of [390,1440]) await check('Phase 20 activity '+width,{},async page=>{
    await page.setViewportSize({width,height:800})
    await open(page)
    await page.getByRole('button',{name:'Notifications',exact:true}).filter({visible:true}).first().click({timeout:3500})
    const dialog=page.locator('.activity-sheet')
    await dialog.locator('header').hover({timeout:3000})
    const inset=await dialog.evaluate(el=>{
      const outer=el.getBoundingClientRect(), inner=el.querySelector('header').getBoundingClientRect()
      return [inner.left-outer.left,outer.right-inner.right,inner.top-outer.top]
    })
    assert.ok(inset.every(n=>n>=12),JSON.stringify(inset))
  })
  await check('Phase 20 room recovery',{roomPeer:true},async page=>{
    await page.setViewportSize({width:1440,height:840})
    const dropped=new Set()
    await page.route(/\/assets\/(RoomsView|RoomView|ChatDrawer)-.*\.js$/,route=>{
      const name=route.request().url().split('/').pop().split('-')[0]
      if(dropped.has(name))return route.continue()
      dropped.add(name)
      return route.abort('failed')
    })
    await open(page)
    await page.evaluate(()=>{window.__initialAudio=document.querySelector('audio')})
    await open.room(page)
    await page.locator('.social .social-top').first().waitFor({state:'attached',timeout:3500})
    assert.equal(await page.getByText('Retry panel').count(),0)
    assert.ok(await page.evaluate(()=>window.__initialAudio===document.querySelector('audio')))
    if(await page.locator('script[src*="/assets/"]').count()) assert.ok(dropped.has('RoomView') && dropped.has('ChatDrawer'))
  })
  for(const room of [true,false]) await check('Phase 13 '+(room?'room replay':'direct reply'),{roomPeer:true},async page=>{
    await page.setViewportSize({width:360,height:780})
    await page.addInitScript(()=>{
      const original={id:'original',author:'integrity',authorHandle:'integrity',text:'Question',time:'12:00',createdAt:Date.now()}
      localStorage.setItem('echosync_public_lounge_v1',JSON.stringify([original]))
      localStorage.setItem('echosync_messages_v3',JSON.stringify({'integrity-room':[{...original,id:'cached',author:'peer'}]}))
    })
    await open(page)
    if(room){
      await open.room(page)
      const close=page.locator('.social:not(.lounge-drawer,.solo-queue-drawer)').first().getByRole('button',{name:'Close panel',exact:true})
      if(await close.isVisible())await close.click()
    }
    await page.evaluate(room=>{
      const peer=new BroadcastChannel('echosync-room-sync')
      const send=(id,parent)=>peer.postMessage({type:room?'chat':'lounge-message',roomId:'integrity-room',sender:'test-peer',message:{
        id,author:'peer',authorHandle:'peer',text:'Response '+id,time:'12:01',createdAt:Date.now(),
        replyTo:{id:parent,handle:'integrity',text:'Question'}
      }})
      send('cached','missing')
      send('answer','original')
      send('answer','original')
      setTimeout(()=>peer.close(),100)
    },room)
    const bell=page.getByRole('button',{name:'Notifications',exact:true})
    await bell.getByTestId('activity-unread').waitFor({timeout:3500})
    await bell.click()
    const dialog=page.getByRole('dialog')
    await dialog.getByText('Response answer',{exact:true}).waitFor({timeout:3500})
    assert.equal(await dialog.getByText('Response cached').count(),0)
    if(!room)await dialog.getByText('Reply in Public Lounge').waitFor({timeout:3500})
  })
  for(const width of [360,1440]) await check('Realtime room activity '+width,{roomPeer:true},async page=>{
    await page.setViewportSize({width,height:780})
    await monitorPings(page)
    await open(page)
    await open.room(page)
    await page.evaluate(()=>{document.documentElement.dataset.theme='light'})
    const panel=page.locator('.social:not(.lounge-drawer,.solo-queue-drawer)').first()
    const close=panel.getByRole('button',{name:'Close panel',exact:true})
    if(await close.isVisible()) await close.click()
    await page.evaluate(()=>{
      const peer=new BroadcastChannel('echosync-room-sync')
      const message={id:'reader-test',author:'peer',authorHandle:'peer',text:'Hello @integrity. '+ 'm'.repeat(150),createdAt:Date.now(),time:'12:00'}
      for(let i=0;i<2;i++) peer.postMessage({type:'chat',roomId:'integrity-room',sender:'test-peer',message})
      setTimeout(()=>peer.close(),100)
    })
    const bell=page.getByRole('button',{name:'Notifications',exact:true})
    await bell.getByTestId('activity-unread').waitFor()
    await bell.click()
    const dialog=page.getByRole('dialog')
    await dialog.getByRole('button',{name:'Open Chat',exact:true}).click()
    const copy=panel.locator('.message-copy').filter({hasText:'Hello @integrity'})
    await copy.waitFor()
    assert.equal(await page.evaluate(()=>window.__pings),1)
    await checkBubbleMenu(page,copy)
    assert.equal(await copy.evaluate(el=>el.scrollWidth<=el.clientWidth+1),true)
    await panel.locator('.social-tab').filter({hasText:'Lyrics'}).click()
    await page.evaluate(()=>{
      const peer=new BroadcastChannel('echosync-room-sync')
      peer.postMessage({type:'chat',roomId:'integrity-room',sender:'test-peer',message:{id:'while-lyrics',author:'peer',text:'During lyrics',time:'12:01'}})
      setTimeout(()=>peer.close(),100)
    })
    await panel.getByTestId('room-tab-unread').waitFor()
    assert.equal(await panel.getByTestId('room-tab-unread').innerText(),'1')
    if(width>960)await bell.getByTestId('activity-unread').waitFor()
    await panel.locator('.social-tab').filter({hasText:'Room chat'}).click()
    await panel.locator('.message-copy').filter({hasText:'During lyrics'}).waitFor()
    await panel.getByTestId('room-tab-unread').waitFor({state:'detached'})
    assert.equal(await page.getByRole('button',{name:'Room chat',exact:true}).locator('.mobile-tab-badge').count(),0)
  })
  for(const width of [320,390,1440]) await check('Realtime mentions '+width,{roomPeer:true},async page=>{
    await monitorPings(page)
    await page.setViewportSize({width,height:width===320?568:810})
    await page.addInitScript(()=>localStorage.setItem('echosync.theme','light'))
    await open(page)
    await page.keyboard.press('Tab')
    await page.evaluate(()=>{
      const peer=new BroadcastChannel('echosync-room-sync')
      for(const [id,text] of [['other','@integrity2'],['tag','Hello @Integrity. '+ 'x'.repeat(130)],['tag','Hello @Integrity.']]) {
        peer.postMessage({type:'lounge-message',sender:'test-peer',message:{id,author:'peer',authorHandle:'peer',text,time:'12:00',reactions:[]}})
      }
      setTimeout(()=>peer.close(),100)
    })
    const bell=page.getByRole('button',{name:'Notifications',exact:true})
    await bell.getByTestId('activity-unread').waitFor()
    assert.equal(await bell.getByTestId('activity-unread').innerText(),'1')
    await bell.click()
    const dialog=page.getByRole('dialog')
    await dialog.getByText('Mention in Public Lounge').waitFor()
    assert.equal(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth+1),true)
    await dialog.getByRole('button',{name:'Open',exact:true}).click()
    const msg=page.getByTestId('lounge-message').filter({hasText:'Hello @Integrity'})
    await msg.waitFor()
    assert.equal(await page.evaluate(()=>window.__pings),1)
    await checkBubbleMenu(page,msg)
    await page.waitForTimeout(400)
    assert.equal(await msg.locator('.bubble').evaluate(el=>getComputedStyle(el).backgroundColor),'rgb(238, 240, 248)')
    assert.equal(await msg.locator('.avatar').evaluate(el=>getComputedStyle(el).backgroundColor),'rgb(54, 76, 144)')
    assert.equal(await msg.evaluate(el=>el.scrollWidth<=el.clientWidth+1),true)
    assert.equal(await bell.getByTestId('activity-unread').count(),0)
  })
  for(const width of [360,390,1440]) await check('Sidebar home '+width,{},async page=>{
    await page.setViewportSize({width,height:width>960?900:800})
    await open(page)
    assert.ok(await page.locator(width>960?'.studio-rail [aria-label=Search]':'.mobile-bottom-bar [aria-label=Search]').isVisible())
    const metrics=await page.evaluate(()=>{
      const box=s=>document.querySelector(s).getBoundingClientRect()
      return [document.documentElement.scrollWidth,box('.mix-board').top,box('.station .radio-seed').bottom,box('.station .panel-action').top,box('.board-switch').right,box('.stage-bar').height]
    })
    console.log('geometry',width,metrics)
    assert.ok(metrics[0]<=width && metrics[2]<=metrics[3] && metrics[4]<=width && metrics[5]===0)
    const station=page.locator('.station .radio-seed')
    const artist=await station.innerText()
    if (await page.locator('.station-change').count()) {
      await page.locator('.station-change').click()
      assert.notEqual(await station.innerText(),artist)
    }
    await page.getByRole('button',{name:'My music',exact:true}).click()
    await page.locator('.personal-shelves').waitFor()
    await page.getByRole('button',{name:'Discover',exact:true}).click()
    await page.getByRole('button',{name:'Notifications',exact:true}).click()
    await page.getByRole('heading',{name:'Recent activity'}).waitFor()
    await page.keyboard.press('Escape')
    await page.locator(width>960?'.studio-rail [data-menu]':'.mobile-bottom-bar [data-menu]').click()
    await page.locator('.side-tools [aria-label="Settings"]').click()
    await page.getByRole('heading',{name:'Your account & listening'}).waitFor()
    await page.keyboard.press('Escape')
    assert.equal(await page.locator('.side-tools [aria-label*="Search"]').count(),0)
    await page.locator('.spotlight-search').click()
    await page.waitForFunction(()=>document.activeElement?.id==='canonical-search-input')
    await page.locator('#search-command-surface').evaluate(el=>Promise.all(el.getAnimations().map(a=>a.finished)))
    const popup=await page.locator('#search-command-surface').boundingBox()
    assert.ok(popup.x>=10 && popup.y>=10 && Math.abs(popup.x+popup.width/2-width/2)<2 && Math.abs(popup.y+popup.height/2-(width>960?450:400))<2,JSON.stringify(popup))
    await page.keyboard.press('Escape')
    await open.room(page)
  })

    for (const mobile of [false,true]) await check('Two clients keep room playback during navigation and reconnect '+(mobile?'mobile':'desktop'), {roomPeer:true}, async host=>{
      const guestContext=await browser.newContext({storageState:fixtureState({roomPeer:true,activeUser:'peer'}),viewport:mobile?{width:390,height:844}:{width:1440,height:900}})
      try {
        await installFixtures(guestContext)
        const guest=await guestContext.newPage()
        let offline=false
        for(const [page,peer] of [[host,guest],[guest,host]]) {
          page.setDefaultTimeout(6500)
          if(mobile) await page.addInitScript(()=>{
            const rooms=JSON.parse(localStorage.getItem('echosync_rooms_v3'))
            rooms[0].private=false
            rooms[0].members=['integrity']
            delete rooms[0].roles.peer
            localStorage.setItem('echosync_rooms_v3',JSON.stringify(rooms))
          })
          await page.exposeFunction('relay',async data=>{
            if(!offline && !peer.isClosed()) await peer.evaluate(d=>window.syncChannel?.dispatchEvent(new MessageEvent('message',{data:d})),data).catch(()=>{})
          })
          await page.addInitScript(()=>{
            window.BroadcastChannel=class extends BroadcastChannel {
              constructor(name){super(name);if(name==='echosync-room-sync')window.syncChannel=this}
              postMessage(data){if(this===window.syncChannel)void window.relay(data)}
            }
          })
        }
        const transport=host.locator('.dock-play:visible').first()
        const playing=()=>!document.querySelector('[data-testid=root-audio]').paused && document.querySelector('[data-testid=root-audio]').currentTime>.2
        for(const page of [host,guest]){
          await open(page)
          if(page===guest && mobile){
            if(await host.evaluate(()=>document.querySelector('audio').paused))await transport.click()
            await host.waitForFunction(playing)
            await host.waitForFunction(()=>document.querySelector('audio').currentTime>3.5)
          }
          if (mobile && page===guest) await page.locator('.mobile-bottom-bar [aria-label="Rooms"]').click()
          else await page.locator('.studio-rail').getByRole('button',{name:'Listening rooms',exact:true}).first().click()
          await page.locator('.room-card').filter({hasText:'Integrity Room'}).first().click()
          await page.locator('.room-head').waitFor()
        }
        if(await host.evaluate(()=>document.querySelector('[data-testid=root-audio]').paused)) await transport.click()
        await host.waitForFunction(playing)
        await guest.waitForFunction(playing)
        if(mobile){
          const head=await host.evaluate(()=>document.querySelector('audio').currentTime)
          await guest.waitForFunction(time=>Math.abs(document.querySelector('audio').currentTime-time)<1,head,{timeout:3000})
        }
        console.log('Joined playback')
        if(mobile) await guest.locator('.mobile-bottom-bar [aria-label="Home"]').click()
        else await guest.locator('.studio-rail').getByRole('button',{name:'Home',exact:true}).first().click()
        await guest.getByRole('button',{name:'Close leave room dialog'}).click()
        await guest.locator('.es-modal-card').waitFor({state:'detached'})
        await guest.locator('.room-head').waitFor()
        if(mobile) await guest.locator('.mobile-bottom-bar [aria-label="Home"]').click()
        else await guest.locator('.studio-rail').getByRole('button',{name:'Home',exact:true}).first().click()
        await guest.getByRole('button',{name:'Keep Room in Background'}).click()
        await guest.locator('.home-view').waitFor()
        const seek=host.getByLabel('Seek playback',{exact:true}).first()
        await seek.focus()
        await seek.evaluate(input=>{
          Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(input,'32')
          input.dispatchEvent(new Event('change',{bubbles:true}))
          input.dispatchEvent(new Event('input',{bubbles:true}))
        })
        await host.waitForFunction(()=>document.querySelector('audio').currentTime>=30)
        await guest.waitForFunction(()=>document.querySelector('audio').currentTime>=30)
        console.log('Seek synchronized')
        await transport.click()
        await guest.waitForFunction(()=>document.querySelector('[data-testid=root-audio]').paused)
        await transport.click()
        await guest.waitForFunction(playing)
        console.log('Resumed on Home')
        offline=true
        await transport.click()
        await host.waitForFunction(()=>document.querySelector('[data-testid=root-audio]').paused)
        await host.waitForTimeout(350)
        // The page can return before Wi-Fi reconnects. Its first request is lost.
        await guest.evaluate(()=>window.dispatchEvent(new Event('pageshow')))
        offline=false
        await guest.evaluate(()=>window.dispatchEvent(new Event('online')))
        await guest.waitForFunction(()=>document.querySelector('[data-testid=root-audio]').paused)
        console.log('Recovered missed pause')
        const positions=await Promise.all([host,guest].map(page=>page.evaluate(()=>document.querySelector('audio').currentTime)))
        assert.ok(Math.abs(positions[0]-positions[1])<.25,JSON.stringify(positions))
        await guest.evaluate(()=>window.syncChannel.dispatchEvent(new MessageEvent('message',{data:{
          type:'state',command:'PLAY',sender:'late',roomId:'integrity-room',index:0,
          isPlaying:true,stateVersion:1,ts:1,time:0,lastActorId:'integrity'
        }})))
        await guest.waitForTimeout(300)
        assert.ok(await guest.evaluate(()=>document.querySelector('audio').paused))
        if(mobile){
          await transport.click()
          await guest.waitForFunction(playing)
          await guest.getByRole('button',{name:/Return to Room/}).click()
          await guest.getByRole('button',{name:'Leave',exact:true}).click()
          await guest.getByRole('button',{name:'Leave Room',exact:true}).click()
          await guest.locator('.mobile-bottom-bar [aria-label="Public lounge"]').waitFor()
          await guest.locator('.mobile-bottom-bar [aria-label="Rooms"]').click()
          await guest.locator('.room-card').filter({hasText:'Integrity Room'}).first().click()
          await guest.waitForFunction(playing)
          const clocks=await Promise.all([host,guest].map(p=>p.evaluate(()=>document.querySelector('audio').currentTime)))
          assert.ok(Math.abs(clocks[0]-clocks[1])<1,JSON.stringify(clocks))
        }
      } finally {await guestContext.close()}
    })
    for(const width of [360,1440]) await check('Phase 14 public profile isolation '+width,{roomPeer:true},async page=>{
      await page.setViewportSize({width,height:800})
      await page.goto(APP_URL+'/@peer',{waitUntil:'domcontentloaded'})
      await page.locator('.channel-name').waitFor()
      await page.locator('.boot').waitFor({state:'detached'})
      await page.evaluate(()=>{
        localStorage.setItem('echosync_playlists_v1',JSON.stringify({peer:[{id:'secret',visibility:'private',trackIds:['kesariya']}]}))
        localStorage.setItem('echosync_recent_v1',JSON.stringify({peer:['kesariya']}))
        const peer=new BroadcastChannel('echosync-room-sync')
        peer.postMessage({type:'cloud-directory',sender:'cloud-directory',profiles:[{id:'peer',username:'peer',display_name:'Updated Peer',privacy_settings:{allowInvites:false,showActivity:false}}],playlists:[{id:'shared',owner_id:'peer',visibility:'public',name:'Shared mix',tracks:[]}]})
        setTimeout(()=>peer.close(),100)
      })
      const profile=page.getByTestId('user-profile')
      await profile.getByText('Updated Peer',{exact:true}).first().waitFor({timeout:5000})
      await profile.getByText('Shared mix',{exact:true}).first().waitFor({timeout:3500})
      assert.deepEqual(await page.evaluate(()=>JSON.parse(localStorage.getItem('echosync_recent_v1')).peer),['kesariya'])
      assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('echosync_playlists_v1')).peer[0].id),'secret')
      assert.equal(await profile.getByRole('button',{name:'Invite',exact:true}).count(),0)
      await page.evaluate(()=>{
        const peer=new BroadcastChannel('echosync-room-sync')
        peer.postMessage({type:'channel-profile',sender:'profile-peer',profile:{userId:'peer',ts:Date.now(),sharing:true,activity:{id:'hidden',title:'Hidden track'},playlists:[]}})
        setTimeout(()=>peer.close(),100)
      })
      await page.waitForTimeout(300)
      assert.equal(await profile.getByTestId('channel-live').count(),0)
      assert.equal(await profile.getByText('Shared mix',{exact:true}).count(),1)
    })
    await check('Phase 14 shared playlist opens author profile',{},async page=>{
      await page.setViewportSize({width:360,height:800})
      await page.addInitScript(()=>localStorage.setItem('echosync_playlists_v1',JSON.stringify({integrity:[{id:'mix-one',name:'Shared mix',visibility:'public',trackIds:['chaleya']}]})))
      await page.goto(APP_URL+'/playlist/mix-one',{waitUntil:'domcontentloaded'})
      await page.locator('.public-playlist').getByRole('button',{name:'@integrity',exact:true}).click({timeout:8000})
      await page.locator('.channel-name').waitFor({timeout:5000})
      assert.equal(new URL(page.url()).pathname,'/@integrity')
    })
    for (const width of [390,1440]) await check('Player interactions '+width,{multiArtist:true},async page=>{
      await page.setViewportSize({width,height:800})
      await open(page)
      const stage=page.locator('.stage-scroll')
      await stage.hover()
      await page.mouse.wheel(0,500)
      await page.waitForFunction(()=>document.querySelector('.stage-scroll').scrollTop>100,null,{timeout:4000})
      await page.locator(width>960?'.studio-rail':'.mobile-bottom-bar').getByRole('button',{name:'Home',exact:true}).click({timeout:3500})
      await page.waitForFunction(()=>document.querySelector('.stage-scroll').scrollTop<2,null,{timeout:3500})
      await page.getByRole('button',{name:'Play Chaleya',exact:true}).first().click()
      await page.waitForFunction(()=>document.querySelector('audio').currentTime>0.2)
      if(width>960)await page.getByRole('button',{name:'Open full player',exact:true}).filter({visible:true}).click()
      const art=page.locator('.fp-art-wrap')
      await art.getByLabel('Show skip controls').click({timeout:4000})
      await art.getByLabel('Forward 10 seconds').click({timeout:2500})
      await page.waitForFunction(()=>document.querySelector('audio').currentTime>=10,null,{timeout:3000})
      await art.getByLabel('Back 10 seconds').click({timeout:2500})
      await page.waitForFunction(()=>document.querySelector('audio').currentTime<6,null,{timeout:3000})
      await page.route('**/api/ytmusic?*',route=>new URL(route.request().url()).searchParams.get('action')==='radio'
        ? route.fulfill({json:{songs:[{videoId:'newSongXXXX',title:'New suggestion',artist:'Fixture',duration:180}]}})
        : route.fallback())
      await page.locator('#fp-tab-related').click({timeout:3000})
      const filters=page.getByRole('group',{name:'Similar song filters'})
      await filters.getByText('Familiar').click({timeout:4000})
      await page.getByText('No matching songs. Try All.').waitFor({timeout:2500})
      await filters.getByText('Discover').click()
      await page.locator('.fp-related').getByText('New suggestion',{exact:true}).first().waitFor({timeout:2500})
      if(width<960){
        const cdp=await page.context().newCDPSession(page)
        let head=await page.locator('.fp-head').boundingBox()
        const drag=(type,dy)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x:195,y:head.y+head.height/2+dy}]})
        head=await page.locator('.fp-mobile-tabs').boundingBox()
        for (const [dy,tab] of [[80,'player'],[-70,'queue'],[80,'player']]) {
          head=await page.locator(".fp-mobile-tabs").boundingBox()
          assert.ok(head.x>=0 && head.x+head.width<=width)
          await drag('touchStart',0)
          await drag('touchMove',dy)
          await drag('touchEnd',dy)
          await page.locator('#fp-tab-'+tab+'[aria-selected=true]').waitFor({timeout:1800})
        }
        head=await page.locator('.fp-head').boundingBox()
        await drag('touchStart',0)
        await drag('touchMove',80)
        await page.waitForFunction(()=>!!document.querySelector('.full-player').style.translate,null,{timeout:2000})
        await drag('touchEnd',80)
        await page.locator('.full-player').waitFor({state:'detached',timeout:2500})
        await page.getByTestId('lounge-mobile-btn').click({timeout:3000})
        const lounge=page.getByTestId('lounge-drawer')
        await lounge.locator('.social-top').hover({timeout:3000})
        head=await lounge.locator('.social-top').boundingBox()
        await drag('touchStart',0)
        await drag('touchMove',80)
        await drag('touchEnd',80)
        await lounge.waitFor({state:'hidden',timeout:3000})
        assert.equal(await page.getByTestId('root-audio').evaluate(el=>el.paused),false)
      }
    })
    await check('Phase 16 native mobile scroll and desktop wheel switching',{},async page=>{
      await page.setViewportSize({width:320,height:568})
      await open(page)
      const stage=page.locator('.stage-scroll')
      const native=()=>page.waitForFunction(()=>{
        const el=document.querySelector('.stage-scroll')
        return !el.classList.contains('lenis') && getComputedStyle(el).scrollBehavior==='auto'
      },null,{timeout:4000})
      await native()
      assert.equal(await page.locator('.spotlight-search span').evaluate(el=>el.scrollWidth<=el.clientWidth+1),true)
      assert.equal(await page.evaluate(()=>performance.getEntriesByType('resource').some(entry=>entry.name.includes('locomotive-scroll'))),false)
      const cdp=await page.context().newCDPSession(page)
      for(const [type,y] of [['touchStart',410],['touchMove',350],['touchMove',210],['touchEnd',210]])
        await cdp.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x:145,y}]})
      await page.waitForFunction(()=>document.querySelector('.stage-scroll').scrollTop>50,null,{timeout:3000})
      await page.setViewportSize({width:1366,height:768})
      await page.locator('.stage-scroll.lenis').waitFor({timeout:4000})
      await page.emulateMedia({reducedMotion:'reduce'})
      await native()
      await page.emulateMedia({reducedMotion:'no-preference'})
      await page.locator('.stage-scroll.lenis').waitFor({timeout:4000})
      await page.setViewportSize({width:390,height:844})
      await native()
      assert.ok(await stage.isVisible())
    })
    for(const width of [320,1440])await check('Phase 27 album widths '+width,{},async page=>{
      await page.setViewportSize({width,height:800})
      await page.route('**/api/ytmusic?*',route=>new URL(route.request().url()).searchParams.get('action')==='artist'?route.fulfill({json:{name:'Fixture',albums:[{name:'Long album title '.repeat(20),browseId:'MPREfixture'}]}}):route.fallback())
      await page.goto(APP_URL+'/artist/fixture')
      const title=page.locator('.artist-album-card strong').first()
      await title.waitFor({timeout:6000})
      assert.ok(await title.evaluate(el=>el.clientWidth<=176 && el.scrollWidth>el.clientWidth && getComputedStyle(el).textOverflow==='ellipsis'))
      assert.equal(await page.locator('.stage-scroll').evaluate(el=>getComputedStyle(el).scrollbarWidth),'none')
    })
    await check('Surface transitions and profile layouts', {multiArtist:true}, async page=>{
      page.setDefaultTimeout(4500)
      await page.addInitScript(()=>localStorage.setItem('echosync_playlists_v1',JSON.stringify({integrity:[{id:'mix-1',name:'Long playlist title for overflow checking',trackIds:['chaleya','excuses'],visibility:'private'}]})))
      await page.route('**/assets/index-*.js',async route=>{
        await new Promise(resolve=>setTimeout(resolve,300))
        await route.continue()
      },{times:1})
      await page.goto(APP_URL,{waitUntil:'commit'})
      await page.locator('.boot').waitFor()
      await page.locator('.studio-rail').waitFor()
      await page.locator('.studio-rail [aria-label="Search"]').click()
      await page.waitForFunction(()=>document.activeElement?.id==='canonical-search-input')
      await page.keyboard.press('Escape')
      await page.locator('.studio-rail').waitFor()
      await page.locator('.studio-rail [data-menu]').click()
      assert.equal(await page.evaluate(()=>document.documentElement.dataset.theme),'light')
      await page.locator('.theme-switch:visible').first().click()
      await page.waitForFunction(()=>document.documentElement.dataset.theme==='dark')
      await page.locator('.theme-switch:visible').first().click()
      await page.waitForFunction(()=>document.documentElement.dataset.theme==='light')
      await page.locator('.sidebar.mobile-open').waitFor()
      for (const [path,selector] of [['/library','.playlist-card'],['/artist/abdul-hannan','.artist-name'],['/@integrity','.channel-name']]) {
        await page.goto(APP_URL+path,{waitUntil:'domcontentloaded'})
        await page.locator(selector).first().waitFor()
        for (const width of [1440,390,320]) {
          await page.setViewportSize({width,height:800})
          await page.waitForTimeout(500)
          if (path!=='/library') {
            const header=await page.locator('.artist-hero,.channel-header').first().boundingBox()
            assert.ok(header.height<(width>700?250:390),JSON.stringify({width,path,header}))
          }
          const overflow=await page.locator('.stage-content, .playlist-controls, .artist-actions, .channel-actions, .playlist-card').evaluateAll(nodes=>nodes.filter(node=>node.clientWidth && node.scrollWidth>node.clientWidth+2).map(node=>[node.className,node.scrollWidth,node.clientWidth]))
          assert.deepEqual(overflow,[],JSON.stringify({width,path,overflow}))
        }
      }
    })
    await check('Cold dashboard entrance and reduced motion', {}, async page => {
      await page.addInitScript(() => {
        window.entriesSeen = []
        document.addEventListener('animationstart', event => {
          if (event.target.matches('.mix-board > .mix-panel')) window.entriesSeen.push(event.animationName)
        })
      })
      for (const width of [1440,390]) {
        await page.setViewportSize({width,height:840})
        for (const reducedMotion of ['no-preference','reduce']) {
          await page.emulateMedia({reducedMotion})
          await page.goto(APP_URL, {waitUntil:'domcontentloaded'})
          const board = page.locator('.mix-board').first()
          await board.waitFor()
          const bounds = await board.boundingBox()
          const artwork = await board.locator('.spotlight').first().evaluate(async card => {
            const image = new Image()
            image.src = getComputedStyle(card, '::before').backgroundImage.split('"')[1]
            await image.decode()
            return [image.naturalWidth, image.naturalHeight, performance.getEntriesByName(image.src)[0]?.encodedBodySize]
          })
          assert.deepEqual(artwork.slice(0,2), [808,712])
          assert.ok(artwork[2] > 0 && artwork[2] < 80000, 'spotlight asset budget: '+artwork[2])
          const boot = page.locator('.boot')
          await boot.waitFor()
          assert.ok(await page.locator('#root').evaluate(node=>node.inert))
          if (reducedMotion==='no-preference') {
            await page.waitForFunction(()=>{
              const node=document.querySelector('.boot')
              return node && +getComputedStyle(node).opacity < .98 && +getComputedStyle(node).opacity > .02
            })
          }
          await page.waitForFunction(()=>!document.querySelector('.boot'))
          const elapsed = await page.evaluate(()=>performance.now()-performance.getEntriesByName('skeleton-start')[0].startTime)
          console.log(width,reducedMotion,Math.round(elapsed),'ms')
          assert.ok(elapsed>=2480)
          assert.equal(await page.locator('#root').evaluate(node=>node.inert),false)
          const after = await board.boundingBox()
          assert.ok(Math.abs(bounds.height-after.height)<2 && Math.abs(bounds.y-after.y)<2, JSON.stringify({width,bounds,after}))
          const animations = await page.evaluate(()=>window.entriesSeen.filter(name=>name==='glide-in'))
          assert.equal(animations.length, reducedMotion==='reduce'?0:4)
        }
      }
    })

    await check('Responsive artwork, category pills and fullscreen transport', {multiArtist:true}, async page => {
      // A tiny fixture masks intrinsic sizing bugs when a large JPEG decodes.
      await page.route('**/*', route => route.request().resourceType() === 'image'
        ? route.fulfill({contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1080"><rect width="1080" height="1080" fill="#426"/></svg>'})
        : route.fallback())
      await page.goto(APP_URL, {waitUntil:'domcontentloaded'})
      await page.locator('.quick-card').first().waitFor()
      await page.locator('.home-mix-card').first().waitFor()
      await page.evaluate(() => document.fonts.ready)
      const sizes = [[767,900],[768,900],[769,900],[959,900],[960,900],[1050,900],[1051,900],[1052,900],[1920,1080],[1366,768],[1440,900],[1280,720],[1024,650],[961,600],[820,1024],[844,390],[667,375],[568,320],[430,932],[390,844],[360,640],[320,568]]
      async function resize(width,height) {
        await page.setViewportSize({width,height})
        await page.waitForFunction((wide) => {
          const tabs = document.querySelectorAll('.fp-mobile-tabs button')
          return !tabs.length || tabs.length === (wide ? 3 : 4)
        },width>960)
        await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))))
      }
      const failures = []
      async function inspect(player) {
        failures.push(...await page.evaluate(player => {
          const errors = []
          const check = (ok, name) => { if (!ok) errors.push(innerWidth+'x'+innerHeight+' '+name) }
          const box = el => el.getBoundingClientRect()
          const inside = (a,b) => a.width>0 && a.height>0 && a.left>=b.left-1 && a.right<=b.right+1 && a.top>=b.top-1 && a.bottom<=b.bottom+1
          const separate = (a,b) => a.right<=b.left+1 || a.left>=b.right-1 || a.bottom<=b.top+1 || a.top>=b.bottom-1
          const group = selector => {
            const nodes = [...document.querySelectorAll(selector)].map(box).filter(r=>r.width)
            for(const [i,r] of nodes.entries()) {
              check(inside(r,{left:0,right:innerWidth,top:0,bottom:innerHeight}),selector+' offscreen '+i+' '+JSON.stringify(r))
              check(nodes.slice(i+1).every(s=>separate(r,s)),selector+' collision '+i)
            }
          }
          if(player) {
            group('.fp-head,.fp-mobile-tabs,.fp-queue,.fp-art-wrap,.fp-title,.fp-artist,.fp-timeline,.fp-controls,.fp-bottom-row')
            group('.fp-controls button,.fp-bottom-row button,.fp-bottom-row input,.fp-mobile-tabs button')
            check(document.querySelectorAll('.fp-mobile-tabs [aria-selected=true]').length===1,'selected tab')
            const art = box(document.querySelector('.fp-art-wrap'))
            check(art.width>80 && Math.abs(art.width-art.height)<1,'player cover')
            const pane = document.querySelector('.fp-left')
            check(pane.scrollHeight<=pane.clientHeight+1 && pane.scrollWidth<=pane.clientWidth+1,'transport overflow')
          } else {
            group('.stage-scroll,.mobile-bottom-bar,.mobile-mini,.player-dock')
            group('.studio-rail .rail-button')
            check(document.querySelector('.stage-bar').offsetHeight===0,'unexpected top navigation')
            for(const node of document.querySelectorAll('.home-chip,.track-card-art-wrap,.home-collage,.track-card .cover,.home-collage .cover,.mini-art .cover,.dock-cover .cover')) {
              if (!node.getClientRects().length) continue
              check(inside(box(node),box(node.parentElement)),node.className+' outside parent')
            }
            for(const shelf of document.querySelectorAll('.shelf-scroll,.mix-scroll')) check(inside(box(shelf),box(shelf.parentElement)),'shelf outside section')
            const chips = document.querySelector('.home-chips')
            check(chips.scrollHeight<=chips.clientHeight+1 && chips.scrollWidth<=chips.clientWidth+1,'chip overflow')
          }
          return [...new Set(errors)]
        },player))
      }
      await page.locator('.mix-board .super').click()
      await page.locator('.dock-cover img').evaluate(img=>img.decode())
      assert.ok(await page.locator('.player-dock').evaluate(el=>el.offsetHeight<=96),'oversized desktop cover')
      await page.locator('.dock-expand').click()
      await page.locator('.fp-head button:focus').waitFor()
      await page.keyboard.press('Shift+Tab')
      assert.ok(await page.locator('.full-player :focus').count())
      await page.locator('#fp-tab-queue').focus()
      await page.keyboard.press('ArrowRight')
      await page.locator('#fp-tab-lyrics[aria-selected=true]:focus').waitFor()
      await page.keyboard.press('Home')
      await page.locator('#fp-tab-queue[aria-selected=true]:focus').waitFor()
      await page.keyboard.press('Escape')
      await page.locator('.dock-expand:focus').waitFor()
      await page.keyboard.press('Enter')
      await page.locator('.fp-art-wrap').waitFor({timeout:30000})
      await page.waitForTimeout(400)
      for(const [width,height] of sizes) {
        await resize(width,height)
        await inspect(true)
      }
      await page.getByRole('tab',{name:'Up Next'}).click()
      const queue = page.locator('.fp-queue')
      await queue.waitFor()
      const scrollable = await queue.evaluate(el=>{
        el.scrollTo({top:el.scrollHeight,behavior:'instant'})
        return [el.scrollTop,el.clientHeight,el.scrollHeight,getComputedStyle(el).overflowY]
      })
      if (!scrollable[0] || !/auto|scroll/.test(scrollable[3])) failures.push('Queue scroll: '+scrollable.join(' '))
      await page.getByRole('button',{name:'Close full player'}).click()
      await page.locator('.full-player').waitFor({state:'hidden'})
      for(const [width,height] of sizes) {
        await resize(width,height)
        await page.waitForTimeout(400)
        await inspect(false)
      }
      assert.deepEqual(failures,[])
    })
    await check('short provider media is rejected despite catalog claiming 180s', { duration:180, streamSeconds:30 }, async page => {
      await open(page)
      await page.getByRole('button', {name:'Play Chaleya', exact:true}).first().click()
      await page.waitForFunction(()=>{const a=document.querySelector('[data-testid=root-audio]');return a.duration===30 && a.paused})
      assert.equal(await page.locator('.es-toast-message').filter({hasText:/Track blocked|unavailable|playback failed/i}).count(),0)
      assert.equal(await page.locator('[data-testid=root-audio]').evaluate(audio => audio.paused), true)
    })
    await check('unknown catalog duration remains selectable and confirmed 60-second media plays', { duration: 0, streamSeconds: 60 }, async page => {
      await open(page)
      await page.getByRole('button', { name: 'Play Chaleya', exact: true }).first().click()
      await page.waitForFunction(() => { const audio = document.querySelector('audio'); return audio && !audio.paused && audio.duration === 60 && audio.currentTime > 0.1 })
    })
    await check('quota failure surfaces a visible unsaved warning without pruning user content', {}, async page => {
      await open(page)
      await page.evaluate(() => {
        localStorage.setItem('echosync_messages_v3', JSON.stringify({ sentinel: 'voice-data' }))
        localStorage.setItem('echosync_playlists_v1', JSON.stringify({ sentinel: 'playlist' }))
        localStorage.setItem('echosync_stream_cache_v4', 'disposable')
        localStorage.setItem('echosync_translate.v1', 'true')
        const original = Storage.prototype.setItem
        Storage.prototype.setItem = function (key, value) {
          if (key === 'echosync.likes.v1') throw new DOMException('full', 'QuotaExceededError')
          return original.call(this, key, value)
        }
      })
      await page.locator('button[aria-label^="Like "]:visible').first().click()
      await page.getByText("Changes weren't saved (storage full)", { exact: true }).waitFor()
      const saved = await page.evaluate(() => ({ messages: localStorage.getItem('echosync_messages_v3'), playlists: localStorage.getItem('echosync_playlists_v1'), translationPreference: localStorage.getItem('echosync_translate.v1') }))
      assert.match(saved.messages, /voice-data/)
      assert.match(saved.playlists, /playlist/)
      assert.equal(saved.translationPreference, 'true')
    })
    await check('storage unavailable at startup reports failure without crashing the app', {}, async page => {
      await page.addInitScript(() => {
        Storage.prototype.setItem = () => { throw new DOMException('disabled', 'SecurityError') }
      })
      await page.goto(APP_URL, { waitUntil: 'domcontentloaded' })
      await page.locator('.stage').waitFor({ state: 'visible' })
      await page.getByText("Changes weren't saved (storage full)", { exact: true }).waitFor()
    })
    for (const room of [false, true]) {
      await check(`${room ? 'Room' : 'Lounge'}: denied recording sends nothing; Retry sends real test-device recording`, {}, async page => {
        await page.addInitScript(() => {
          const getUserMedia = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices)
          window.__allowMic = false
          navigator.mediaDevices.getUserMedia = (...args) => window.__allowMic ? getUserMedia(...args) : Promise.reject(new DOMException('denied', 'NotAllowedError'))
        })
        await open(page)
        const rootAudio = await page.locator('[data-testid=root-audio]').elementHandle()
        if (room) {
          await open.room(page)
          await page.locator('.social:not(.lounge-drawer)').waitFor({ state: 'attached' })
          if (!await page.getByRole('button', { name: 'Record voice note', exact: true }).isVisible()) await page.getByRole('button', { name: /Toggle room chat/ }).click()
        } else {
          await page.getByRole('navigation',{name:'Music'}).getByRole('button',{name:'Public lounge',exact:true}).click()
        }
        const panel = page.locator(room ? '.social:not(.lounge-drawer)' : '[data-testid="lounge-drawer"]').first()
        await panel.getByRole('button', { name: room ? 'Record voice note' : 'Record a Lounge voice note', exact: true }).click()
        await panel.getByRole('alert').waitFor()
        assert.equal(await panel.locator('.bubble.voice').count(), 0)
        await page.evaluate(() => { window.__allowMic = true })
        await panel.getByRole('button', { name: 'Retry', exact: true }).click()
        await panel.locator('.recording-console').waitFor()
        // Allow the test microphone to capture actual samples, not a readiness delay.
        await page.waitForTimeout(1000)
        await panel.getByRole('button', { name: 'Send', exact: true }).click()
        await panel.locator('.bubble.voice').waitFor()
        await panel.getByLabel('Voice speed 1x').click()
        await panel.getByLabel('Voice speed 1.5x').waitFor()
        await panel.getByLabel('Voice note position').press('ArrowRight')
        assert.ok(await panel.locator('.voice-note-wave input').evaluate(el=>Number(el.value)>0))
        assert.equal(await panel.getByRole('alert').count(), 0)
        assert.equal(await page.locator('[data-testid=root-audio]').evaluate((audio, original) => audio === original, rootAudio), true)
      })
    }
    for (const mobile of [false, true]) await check((mobile ? 'Mobile' : 'Desktop') + ' extracted Library searches and adds songs through its injected resolver', {}, async page => {
      if (mobile) await page.setViewportSize({ width: 390, height: 844 })
      await open(page)
      const nav = mobile ? page.locator('.mobile-bottom-bar') : page.getByRole('navigation', { name: 'Music' })
      await nav.getByRole('button', { name: mobile ? 'Library' : 'Your library', exact: true }).click()
      await page.getByRole('button', { name: /New playlist/ }).click()
      const dialog = page.getByRole('dialog')
      await dialog.getByLabel('Playlist name').fill('Extraction verification')
      await dialog.getByRole('button', { name: 'Create playlist', exact: true }).click()
      await page.getByRole('textbox', { name: 'Search songs to add to playlist' }).fill('Kesariya')
      const result = page.locator('.playlist-search-row').filter({ hasText: 'Kesariya' }).first()
      await result.getByRole('button', { name: 'Add to this playlist', exact: true }).click()
      await page.locator('.playlist-detail .library-row').filter({ hasText: 'Kesariya' }).waitFor()
    })
    for (const mobile of [false, true]) {
      await check(`${mobile ? 'Mobile' : 'Desktop'}: navigation and player drawers preserve the playing root audio node`, {}, async page => {
        if (mobile) await page.setViewportSize({ width: 390, height: 844 })
        await open(page)
        await page.getByRole('button', { name: 'Play Chaleya', exact: true }).first().click()
        await page.waitForFunction(() => {
          const audio = document.querySelector('[data-testid=root-audio]')
          return audio && !audio.paused && audio.currentTime > 0.3
        })
        await page.evaluate(() => {
          const audio = document.querySelector('[data-testid=root-audio]')
          window.__audioContinuity = { node: audio, source: audio.currentSrc, time: audio.currentTime, interruptions: [], removals: 0 }
          for (const event of ['emptied', 'loadstart', 'abort', 'pause']) {
            audio.addEventListener(event, () => window.__audioContinuity.interruptions.push(event))
          }
          new MutationObserver(records => {
            for (const record of records) for (const node of record.removedNodes) {
              if (node === audio || node.contains?.(audio)) window.__audioContinuity.removals++
            }
          }).observe(document.querySelector('.app'), { childList: true, subtree: true })
        })
        if (mobile) await page.getByRole('button',{name:'Close full player'}).click()
        const nav = page.locator(mobile ? '.mobile-bottom-bar' : '.studio-rail')
        await nav.getByRole('button', { name: mobile ? /^Library/ : /^Your library/ }).click()
        await page.locator('.library-view').waitFor()
        await page.getByRole('button', { name: 'Liked songs', exact:true }).click()
        await nav.getByRole('button', { name: mobile ? /^Rooms/ : /^Listening rooms/ }).click()
        await page.locator('.rooms-view').waitFor()
        await nav.getByRole('button', { name: 'Home', exact: true }).click()
        await page.getByRole('button', { name: 'Play Chaleya', exact: true }).first().waitFor()
        await page.getByRole('button', { name: mobile ? 'Open full player' : 'Expand player', exact: true }).filter({ visible: true }).click()
        await page.locator('.full-player').waitFor()
        await page.getByRole('button', { name: 'Close full player', exact: true }).click()
        await page.locator('.full-player').waitFor({ state: 'detached' })
        if (!mobile) {
          await page.locator('[data-testid=queue-btn]').click()
          await page.locator('[data-testid=solo-queue-drawer]').waitFor()
          await page.getByRole('button', { name: 'Close queue', exact: true }).click()
        }
        await page.locator(mobile ? '[data-testid=lounge-mobile-btn]' : '.studio-rail [aria-label="Public lounge"]').click()
        await page.locator('[data-testid=lounge-drawer]').waitFor()
        await page.getByRole('button', { name: 'Close lounge', exact: true }).click()
        await page.waitForFunction(() => {
          const saved = window.__audioContinuity
          return saved.node.currentTime > saved.time + 0.2
        })
        assert.deepEqual(await page.evaluate(() => {
          const saved = window.__audioContinuity
          return { sameNode: saved.node === document.querySelector('[data-testid=root-audio]'), connected: saved.node.isConnected,
            sameSource: saved.source === saved.node.currentSrc, paused: saved.node.paused,
            removals: saved.removals, interruptions: saved.interruptions }
        }), { sameNode: true, connected: true, sameSource: true, paused: false, removals: 0, interruptions: [] })
      })
    }
    await check('Personal favorites ignore late autoplay after a manual replay',{trackOverrides:{chaleya:{youtubeVideoId:'chaleyaXXXX'}}},async page=>{
      await page.addInitScript(()=>localStorage.setItem('echosync.likes.v1',JSON.stringify({integrity:['chaleya']})))
      await open(page)
      await page.getByRole('button',{name:'My music',exact:true}).click()
      await page.getByText('Play likes',{exact:true}).click()
      const audio=page.getByTestId('root-audio')
      await page.waitForFunction(()=>document.querySelector('[data-testid=root-audio]').currentTime>0.2)
      let release
      const response=new Promise(resolve=>{release=resolve})
      await page.route('**/api/ytmusic?*',async route=>{
        if(new URL(route.request().url()).searchParams.get('action')!=='radio')return route.fallback()
        await response
        await route.fulfill({json:{songs:[{videoId:'excusesXXXX',title:'Late suggestion',artist:'Fixture',duration:180}]}})
      })
      const request=page.waitForRequest(req=>req.url().includes('action=radio'),{timeout:5000})
      await audio.evaluate(el=>{el.currentTime=el.duration-0.2})
      try {
        await request
        await page.getByText('Play likes',{exact:true}).click()
        await page.waitForFunction(()=>{const el=document.querySelector('[data-testid=root-audio]');return !el.paused && el.currentTime>0.1 && el.currentTime<4})
      } finally {release()}
      const chosen=await audio.evaluate(el=>el.currentSrc)
      await page.waitForTimeout(900)
      assert.deepEqual(await audio.evaluate(el=>[el.currentSrc,el.paused]),[chosen,false])
      assert.doesNotMatch(await page.getByTestId('player-dock').innerText(),/Late suggestion/)
    })
    for (const repeatMode of ['off','one','all']) await check('Radio end with autoplay disabled and repeat '+repeatMode,{},async page=>{
      await page.addInitScript(mode=>localStorage.setItem('echosync_settings_v1',JSON.stringify({integrity:{autoplay:false,repeatMode:mode}})),repeatMode)
      await open(page)
      await page.locator('.station .panel-action').click()
      const playing=()=>page.waitForFunction(()=>document.querySelector('[data-testid=root-audio]').currentTime>0.2 && !document.querySelector('[data-testid=root-audio]').paused)
      await playing()
      const audio=page.getByTestId('root-audio')
      const first=await audio.evaluate(el=>el.currentSrc)
      await page.getByTestId('queue-btn').click()
      const rows=page.getByTestId('queue-drawer-row')
      if(await rows.count()) {
        await rows.last().locator('.utr-copy strong').click()
        await page.waitForFunction(src=>document.querySelector('[data-testid=root-audio]').currentSrc!==src,first)
        await playing()
      }
      const last=await audio.evaluate(el=>{el.currentTime=el.duration-0.4;return el.currentSrc})
      await page.waitForTimeout(1550)
      const state=await audio.evaluate(el=>[el.paused,el.currentSrc,el.currentTime])
      assert.equal(state[0],repeatMode==='off')
      assert.equal(state[1],repeatMode==='all'?first:last)
      if(repeatMode!=='off')assert.ok(state[2]>0 && state[2]<5)
    })
    for(const width of [320,390,1440]) await check('Phase 23 music flow '+width,{multiArtist:true},async page=>{
      await page.setViewportSize({width,height:800})
      await open(page)
      page.setDefaultTimeout(4500)
      await page.locator('.spotlight-search').click()
      await page.locator('[data-source=taste]').first().waitFor()
      const input=page.locator('#canonical-search-input')
      await input.fill('Chaleya')
      await page.locator('[data-source=saved]').first().waitFor()
      await input.press('Escape')
      await page.locator(width<960?'.mobile-bottom-bar':'.studio-rail').getByRole('button',{name:width<960?'Library':'Your library',exact:true}).click()
      await page.locator('.library-tabs button').filter({hasText:'Liked songs'}).click()
      const rows=page.locator('.library-row')
      await rows.first().waitFor()
      const ids=()=>rows.evaluateAll(nodes=>nodes.map(n=>n.dataset.trackId))
      const original=await ids()
      assert.ok(original.length>=3)
      await page.getByLabel('Sort saved tracks').selectOption('reverse')
      assert.deepEqual(await ids(),original.slice().reverse())
      const filter=page.getByLabel('Filter saved tracks')
      await filter.fill('Chaleya')
      assert.equal(await rows.count(),1)
      await filter.fill('')
      await page.getByLabel('Sort saved tracks').selectOption('original')
      assert.deepEqual(await ids(),original)
      await page.getByLabel('Play filtered songs').click()
      await page.waitForFunction(()=>document.querySelector('audio').currentTime>0.1)
      if(width>960)await page.getByRole('button',{name:'Open full player',exact:true}).filter({visible:true}).click()
      await page.locator('#fp-tab-queue').click()
      const queue=page.locator('.fp-queue-row')
      const third=await queue.nth(2).getAttribute('data-track-id')
      const audio=await page.locator('[data-testid=root-audio]').elementHandle()
      const find=page.getByLabel('Find in queue')
      const title=await queue.nth(2).locator('.utr-copy strong').first().innerText()
      await find.fill(title)
      await queue.filter({hasText:title}).getByLabel('Play next',{exact:true}).first().click()
      assert.equal(await find.inputValue(),'')
      assert.equal(await queue.nth(1).getAttribute('data-track-id'),third)
      assert.ok(await page.evaluate(el=>!el.paused && el===document.querySelector('audio'),audio))
      assert.ok(await queue.evaluateAll(nodes=>nodes.every(n=>n.scrollWidth<=n.clientWidth+1)))
    })
    for(const width of [1440,360]) await check('Phase 11 search recovery and playback '+width,{},async page=>{
      await page.setViewportSize({width,height:800})
      await open(page)
      let calls=0
      await page.route('**/api/ytmusic?**',async route=>{
        const params=new URL(route.request().url()).searchParams
        if(params.get('action')==='search' && params.get('q')?.toLowerCase()==='chaleya' && ++calls===1)
          return route.fulfill({status:503,json:{}})
        return route.fallback()
      })
      await page.locator('.spotlight-search').click()
      const input=page.locator('#canonical-search-input')
      await input.fill('Chaleya')
      await input.press('Enter')
      await page.locator('.search-recovery button').click({timeout:5000})
      await page.waitForFunction(()=>!document.querySelector('.search-loading,.search-recovery'))
      assert.equal(calls,2)
      const result=page.locator('.search-top-result.search-result').first()
      if(width===1440)await result.press('Space')
      else await result.locator('.search-play').click()
      await page.waitForFunction(()=>document.title.includes('Chaleya') && !document.querySelector('audio').paused && document.querySelector('audio').currentTime>0.3,null,{timeout:5000})
    })
    await check('Phase 11 slow search cannot replace newer selection',{},async page=>{
      await open(page)
      let release, started
      const gate=new Promise(resolve=>{release=resolve})
      const request=new Promise(resolve=>{started=resolve})
      await page.route('**/api/ytmusic?**',async route=>{
        const params=new URL(route.request().url()).searchParams
        if(params.get('action')==='search' && params.get('q')?.toLowerCase()==='chaleya'){
          started()
          await gate
        }
        return route.fallback()
      })
      await page.locator('.spotlight-search').click()
      const input=page.locator('#canonical-search-input')
      await input.fill('Chaleya')
      await input.press('Enter')
      const timeout=new Promise((_,reject)=>setTimeout(()=>reject(new Error('Search request did not start')),5000).unref())
      try {
        await Promise.race([request,timeout])
        await input.fill('Kesariya')
        await input.press('Enter')
        await page.locator('.search-top-result.search-result').filter({hasText:'Kesariya'}).first().press('Enter')
      } finally {release()}
      await page.waitForFunction(()=>document.querySelector('audio').currentTime>5,null,{timeout:10000})
      assert.ok((await page.title()).includes('Kesariya'))
    })
    await check('Rapid track selection keeps the last choice playing', {}, async page => {
      await open(page)
      await page.locator('.boot').waitFor({state:'detached'})
      const play = name => page.getByRole('button', {name:'Play '+name, exact:true}).first().click()
      await play('Chaleya')
      await play('Kesariya')
      const start = Date.now()
      await page.waitForFunction(() => {
        const audio = document.querySelector('[data-testid=root-audio]')
        return document.title.includes('Kesariya') && !audio.paused && audio.currentTime > 0.1
      })
      console.log('Fixture playback after second click', Date.now()-start, 'ms')
      await page.waitForFunction(()=>document.querySelector('[data-testid=root-audio]').currentTime > 5)
      assert.ok((await page.title()).includes('Kesariya'))
    })
    await check('Phase 10 hidden queue advances once and keeps playing on return',{},async page=>{
      await open(page)
      await page.locator('.station .panel-action').click()
      await page.waitForFunction(()=>document.querySelector('audio').currentTime>0.2)
      const audio=page.getByTestId('root-audio')
      const first=await audio.evaluate(el=>{
        Object.defineProperty(document,'hidden',{configurable:true,value:true})
        document.dispatchEvent(new Event('visibilitychange'))
        el.currentTime=el.duration-0.4
        return el.currentSrc
      })
      await page.waitForFunction(src=>{
        const el=document.querySelector('audio')
        return el.currentSrc!==src && !el.paused && el.currentTime>0.2
      },first,{timeout:7000})
      const next=await audio.evaluate(el=>{
        delete document.hidden
        document.dispatchEvent(new Event('visibilitychange'))
        return el.currentSrc
      })
      await page.waitForFunction(()=>document.querySelector('audio').currentTime>1)
      assert.equal(await audio.evaluate(el=>el.currentSrc),next)
    })
    for(const restore of [false,true])await check(restore?'Phase 23 persisted playback restore':'Phase 6 hidden native playback denial resumes on visibility',{},async page=>{
      await open(page)
      await page.evaluate(()=>{
        const audio=document.querySelector('[data-testid=root-audio]')
        const play=audio.play.bind(audio)
        Object.defineProperty(document,'hidden',{configurable:true,value:true})
        audio.play=()=>{
          if(!document.hidden)return play()
          window.blockedNative=true
          return Promise.reject(new DOMException('Blocked in background','NotAllowedError'))
        }
      })
      await page.getByRole('button',{name:'Play Chaleya',exact:true}).first().click()
      await page.waitForFunction(()=>window.blockedNative && navigator.mediaSession.playbackState==='paused')
      await page.evaluate(restore=>{
        delete document.hidden
        if(restore)window.dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true}))
        else document.dispatchEvent(new Event('visibilitychange'))
      },restore)
      await page.waitForFunction(()=>!document.querySelector('audio').paused && document.querySelector('audio').currentTime>0.2)
      assert.equal(await page.getByTestId('audio-root').getAttribute('data-track-id'),'chaleya')
    })
    await check('Phase 6 shuffled queue survives reload paused',{},async page=>{
      await open(page)
      await page.getByRole('button',{name:'Play Chaleya',exact:true}).first().click()
      await page.waitForFunction(()=>document.querySelector('audio').currentTime>0.2)
      await page.getByTestId('shuffle-btn').click()
      await page.getByTestId('queue-btn').click()
      const rows=page.getByTestId('queue-drawer-row')
      const order=()=>rows.evaluateAll(items=>items.map(item=>item.dataset.trackId))
      await rows.first().waitFor()
      const before=await order()
      const current=await page.getByTestId('audio-root').getAttribute('data-track-id')
      await page.reload()
      await page.locator('.boot').waitFor({state:'detached'})
      await page.getByTestId('queue-btn').click()
      await rows.first().waitFor()
      assert.deepEqual(await order(),before)
      assert.equal(await page.getByTestId('audio-root').getAttribute('data-track-id'),current)
      assert.ok(await page.getByTestId('root-audio').evaluate(el=>el.paused))
    })
    for (const trigger of ['online','pageshow','visibilitychange'])
    for (const pause of [false,true]) await check((trigger==='online'?'Phase 6 reconnect ':'Phase 10 '+trigger+' ')+(pause?'respects pause':'restores position'),{},async page=>{
      await page.addInitScript(()=>{
        window.actions={}
        navigator.mediaSession.setActionHandler=(action,fn)=>{window.actions[action]=fn}
      })
      await open(page)
      await page.getByRole('button',{name:'Play Chaleya',exact:true}).first().click()
      const audio=page.getByTestId('root-audio')
      await page.waitForFunction(()=>document.querySelector('audio').currentTime>0.1)
      await audio.evaluate(el=>{el.currentTime=24})
      await page.waitForFunction(()=>document.querySelector('audio').currentTime>24.1)
      if(trigger==='online')await page.context().setOffline(true)
      else await page.evaluate(()=>Object.defineProperty(navigator,'onLine',{configurable:true,value:false}))
      await audio.evaluate(el=>{el.pause();el.dispatchEvent(new Event('error'))})
      await page.waitForTimeout(300)
      if(pause)await page.evaluate(()=>window.actions.pause())
      if(trigger==='online')await page.context().setOffline(false)
      else await page.evaluate(name=>{
        delete navigator.onLine
        const target=name==='pageshow'?window:document
        target.dispatchEvent(new Event(name))
      },trigger)
      if(!pause)await page.waitForFunction(()=>{const a=document.querySelector('audio');return !a.paused && a.currentTime>24.5},null,{timeout:6000})
      await page.waitForTimeout(500)
      const state=await audio.evaluate(el=>[el.paused,el.currentTime,el.currentSrc])
      assert.equal(state[0],pause)
      assert.ok(state[1]>=24 && state[1]<34)
      assert.match(state[2],/chaleya/i)
    })
    await check('Media Session actions use current playback commands and retain the root audio node', {}, async page => {
      await page.addInitScript(() => {
        window.__mediaActions = {}
        window.__mediaSession = { metadata: null, playbackState: 'none',
          setActionHandler(action, handler) { window.__mediaActions[action] = handler },
          setPositionState(value) { this.positionState = value } }
        Object.defineProperty(navigator, 'mediaSession', { configurable: true, value: window.__mediaSession })
      })
      await open(page)
      await page.getByRole('button', { name: 'Play Chaleya', exact: true }).first().click()
      await page.waitForFunction(() => !document.querySelector('[data-testid=root-audio]').paused && window.__mediaSession.metadata?.title === 'Chaleya')
      const original = await page.locator('[data-testid=root-audio]').elementHandle()
      await page.evaluate(() => { window.originalMetadata = window.__mediaSession.metadata; window.__mediaActions.pause() })
      await page.waitForFunction(() => document.querySelector('[data-testid=root-audio]').paused && window.__mediaSession.playbackState === 'paused')
      assert.ok(await page.evaluate(() => window.originalMetadata === window.__mediaSession.metadata), 'pause preserves metadata')
      await page.evaluate(() => {
        const audio=document.querySelector('[data-testid=root-audio]')
        Object.defineProperty(audio,'networkState',{configurable:true,value:HTMLMediaElement.NETWORK_LOADING})
        window.beforeResume=audio.src
        window.__mediaActions.play()
      })
      await page.waitForFunction(() => !document.querySelector('[data-testid=root-audio]').paused)
      assert.ok(await page.evaluate(()=>{const audio=document.querySelector('[data-testid=root-audio]');delete audio.networkState;return audio.src===window.beforeResume}),'buffered resume must not reload the source')
      assert.ok(await page.evaluate(() => window.originalMetadata === window.__mediaSession.metadata), 'resume preserves metadata')
      await page.evaluate(() => window.__mediaActions.seekto({ seekTime: 12 }))
      await page.waitForFunction(() => document.querySelector('[data-testid=root-audio]').currentTime >= 12)
      await page.waitForFunction(() => window.__mediaSession.positionState?.position >= 12)
      await page.evaluate(() => window.__mediaActions.nexttrack())
      await page.waitForFunction(() => window.__mediaSession.metadata?.title && window.__mediaSession.metadata.title !== 'Chaleya' && !document.querySelector('[data-testid=root-audio]').paused)
      await page.evaluate(() => window.__mediaActions.pause())
      await page.waitForFunction(() => document.querySelector('[data-testid=root-audio]').paused)
      assert.equal(await page.locator('[data-testid=root-audio]').evaluate((node, previous) => node === previous, original), true)
      await page.locator('.studio-rail').getByRole('button',{name:'Listening rooms',exact:true}).first().click()
      await page.locator('.room-card').filter({hasText:'Integrity Room'}).first().click()
      await page.locator('.social:not(.lounge-drawer)').waitFor({ state: 'attached' })
      await page.locator('.room-head').waitFor()
      await page.evaluate(() => {
        window.__rolePeer = new BroadcastChannel('echosync-room-sync')
        window.__rolePeer.postMessage({ type: 'role-resolved', sender: 'peer', roomId: 'integrity-room', roles: { integrity: 'listener' } })
      })
      await page.locator('.room-stage-attribution').filter({ hasText: 'Listener' }).waitFor()
      await page.evaluate(async () => {
        await new Promise(requestAnimationFrame)
        window.__mediaActions.play()
        await new Promise(requestAnimationFrame)
      })
      assert.equal(await page.locator('[data-testid=root-audio]').evaluate(node => node.paused), true, 'OS controls bypassed the listener role')
      await page.evaluate(() => window.__rolePeer.close())
    })
    await check('room sync keeps one channel owner and processes peer chat and playback state after navigation', {}, async page => {
      await page.addInitScript(() => {
        const NativeChannel = BroadcastChannel
        window.__channelRecords = []
        window.__makePeer = () => new NativeChannel('echosync-room-sync')
        window.BroadcastChannel = class extends NativeChannel {
          constructor(name) { super(name); this.record = { name, closed: false }; window.__channelRecords.push(this.record) }
          close() { this.record.closed = true; super.close() }
        }
      })
      await open(page)
      const audio = await page.locator('[data-testid=root-audio]').elementHandle()
      await open.room(page)
      await page.locator('.social:not(.lounge-drawer)').waitFor({ state: 'attached' })
      if (!await page.getByRole('button', { name: 'Record voice note', exact: true }).isVisible()) await page.getByRole('button', { name: /Toggle room chat/ }).click()
      await page.getByRole('button', { name: 'Record voice note', exact: true }).waitFor()
      await page.evaluate(() => {
        window.__peer = window.__makePeer()
        const message = { id: 'hook-peer-chat', author: 'peer', userName: 'Peer', type: 'text', text: 'Sync hook peer message', time: '12:00', reactions: [] }
        window.__peer.postMessage({ type: 'chat', sender: 'peer', roomId: 'integrity-room', message })
      })
      const chat = page.locator('.social:not(.lounge-drawer)')
      await chat.getByText('Sync hook peer message', { exact: true }).waitFor()
      assert.equal(await chat.getByText('Sync hook peer message', { exact: true }).count(), 1)
      // A real interaction has occurred, so remote clock updates should seek rather than request autoplay approval.
      await page.evaluate(() => window.__peer.postMessage({ type: 'state', sender: 'peer', roomId: 'integrity-room', index: 0, time: 15, isPlaying: true, ts: Date.now() }))
      await page.waitForFunction(() => { const audio = document.querySelector('[data-testid=root-audio]'); return !audio.paused && audio.currentTime >= 14 })
      await page.getByRole('navigation',{name:'Music'}).getByRole('button', { name: 'Home', exact: true }).click()
      await page.getByRole('button', { name: 'Keep Room in Background', exact: true }).click()
      await page.locator('.modal-scrim').waitFor({ state: 'hidden' })
      await open.room(page)
      await page.locator('.room-head').waitFor()
      assert.equal(await page.evaluate(() => window.__channelRecords.filter(record => !record.closed && record.name === 'echosync-room-sync').length), 1)
      assert.equal(await page.locator('[data-testid=root-audio]').evaluate((node, previous) => node === previous, audio), true)
      await page.evaluate(() => window.__peer.close())
    })
    await check('Queue drawer lists upcoming rows, reorders and removes without interrupting audio', { trackOverrides: { kesariya: { duration: 360 } } }, async page => {
      await page.addInitScript(() => {
        localStorage.setItem('echosync.theme','light')
        localStorage.setItem('echosync.likes.v1', JSON.stringify({ integrity: ['kesariya'] }))
        localStorage.setItem('echosync_recent_v1', JSON.stringify({ integrity: ['excuses'] }))
        const library = JSON.parse(localStorage.getItem('echosync.library.v1'))
        library['tajdar'].track.genre = 'Sufi'
        library['kesariya'].track.duration = 360
        localStorage.setItem('echosync.library.v1', JSON.stringify(library))
      })
      await open(page)
      await page.locator('.quick-card button[aria-label^="Play "]').first().waitFor()
      const chosenTitle=await page.locator('.quick-card .utr-copy strong').first().innerText()
      await page.locator('.quick-card button[aria-label^="Play "]').first().click()
      await page.waitForFunction(() => !document.querySelector('[data-testid=root-audio]').paused)
      await page.waitForTimeout(450)
      assert.deepEqual(await page.locator('.dock-queue-pill .queue-count-badge').evaluate(el=>[getComputedStyle(el).color,getComputedStyle(el).backgroundColor]),['rgb(65, 72, 96)','rgba(0, 0, 0, 0)'])
      const original = await page.locator('[data-testid=root-audio]').elementHandle()
      const source = await original.evaluate(audio => audio.currentSrc)
      await page.locator('[data-testid=queue-btn]').click()
      const drawer = page.locator('[data-testid=solo-queue-drawer]')
      await drawer.locator('.queue-drawer-list').waitFor()
      const titles = () => drawer.locator('[data-testid=queue-drawer-row] .utr-copy strong').allTextContents()
      // Hydration can replace placeholder titles during a move. Compare the
      // complete stable track identities, rather than transient display labels.
      const identities = () => drawer.getByTestId('queue-drawer-row').evaluateAll(nodes => nodes.map(node => node.dataset.trackId))
      const originalIds = await identities()
      const all = await titles()
      assert.ok(all.length > 2, JSON.stringify({upcoming:all,model:await drawer.evaluate(el=>{let fiber=el[Object.keys(el).find(k=>k.startsWith('__reactFiber'))];while(fiber&&!Array.isArray(fiber.memoizedProps?.queue))fiber=fiber.return;return fiber?{index:fiber.memoizedProps.currentIndex,ids:fiber.memoizedProps.queue.map(t=>t.id)}:null}),quick:await page.locator('.quick-card .utr-copy strong').allTextContents(),now:await drawer.locator('[data-testid=queue-now-playing]').innerText()}))
      // Phase B removed the numbered/filter chrome from the drawer markup.
      assert.equal(await drawer.locator('.queue-filter-chips').count(), 0)
      assert.equal(await drawer.locator('.queue-index').count(), 0)
      await drawer.getByRole('button', { name: 'Shuffle queue', exact: true }).waitFor()
      const rowsToDrag = drawer.getByTestId('queue-drawer-row')
      const dragArtwork = async (from,to) => {
        const handle = rowsToDrag.nth(from).locator(':scope > button').first()
        const target = rowsToDrag.nth(to)
        await handle.hover()
        const box = await target.boundingBox()
        await page.mouse.down()
        await page.mouse.move(box.x+20,box.y+box.height/2,{steps:8})
        await page.mouse.up()
      }
      await dragArtwork(0,1)
      assert.equal((await identities())[1], originalIds[0])
      await dragArtwork(1,0)
      assert.deepEqual(await identities(),originalIds)
      const movable = originalIds[1]
      await drawer.getByTestId('queue-drawer-row').nth(1).getByTitle('Move down', { exact: true }).click()
      assert.equal((await identities())[2], movable)
      await drawer.getByTestId('queue-drawer-row').nth(2).getByTitle('Move up', { exact: true }).click()
      assert.deepEqual(await identities(), originalIds)
      await drawer.getByTestId('queue-drawer-row').nth(1).getByTitle('Remove from queue', { exact: true }).click()
      assert.deepEqual(await identities(), originalIds.filter((_, index) => index !== 1))
      assert.ok((await drawer.locator('[data-testid=queue-now-playing]').innerText()).includes(chosenTitle))
      assert.deepEqual(await page.locator('[data-testid=root-audio]').evaluate((audio, previous) => ({ same: audio === previous, paused: audio.paused, source: audio.currentSrc }), original), { same: true, paused: false, source })
    })
    for(const mobile of [false,true]) await check('Phase 15 '+(mobile?'mobile swipe and lyrics resume':'fullscreen keyboard seek'),{},async page=>{
      await page.setViewportSize({width:mobile?390:1440,height:840})
      await page.route('**/lrclib.net/**',route=>route.fulfill({json:{syncedLyrics:Array.from({length:45},(_,i)=>'[00:'+String(i).padStart(2,'0')+'.00] Test line '+i).join('\n')}}))
      await open(page)
      await page.getByRole('button',{name:'Play Chaleya',exact:true}).first().click()
      const audio=page.getByTestId('root-audio')
      await page.waitForFunction(()=>document.querySelector('audio').currentTime>0.2)
      if(mobile){
        const cdp=await page.context().newCDPSession(page)
        const box=await page.getByTestId('mobile-mini-player').boundingBox()
        const point={x:box.x+65,y:box.y+box.height/2}
        for(const [type,dy] of [['touchStart',0],['touchMove',35],['touchMove',105],['touchEnd',105]])
          await cdp.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x:point.x,y:point.y-dy}]})
      }else await page.getByRole('button',{name:'Open full player',exact:true}).filter({visible:true}).click()
      const sheet=page.locator('.full-player')
      await sheet.waitFor({timeout:4000})
      await audio.evaluate(el=>{el.currentTime=85})
      await page.waitForFunction(()=>document.querySelector('audio').currentTime>85.2)
      if(!mobile){
        const slider=sheet.getByRole('slider',{name:'Playback position'})
        await slider.press('Home')
        await page.waitForFunction(()=>document.querySelector('audio').currentTime<4,null,{timeout:2000})
        return
      }
      await sheet.getByRole('tab',{name:'Lyrics'}).click()
      const body=sheet.locator('.lyrics-body')
      await body.locator('.lyric-line.active').waitFor({timeout:5000})
      await page.waitForTimeout(800)
      await body.evaluate(el=>{el.dispatchEvent(new WheelEvent('wheel',{bubbles:true}));el.scrollTo({top:0,behavior:'instant'})})
      await sheet.getByText('Resume sync').waitFor({state:'attached',timeout:2000})
      await page.waitForTimeout(500)
      assert.equal(await body.evaluate(el=>el.scrollTop),0)
      await sheet.getByText('Resume sync').click({timeout:2000})
      await sheet.locator('.auto-toggle[aria-pressed=true]').waitFor({timeout:2000})
      await page.waitForFunction(()=>document.querySelector('.full-player .lyrics-body').scrollTop>100,null,{timeout:2000})
      await body.evaluate(el=>{el.dispatchEvent(new WheelEvent('wheel',{bubbles:true}));el.scrollTo({top:0,behavior:'instant'})})
      await page.waitForFunction(()=>document.querySelector('.full-player .lyrics-body').scrollTop>100,null,{timeout:8000})
    })
    await check('Full player omits Sleep Timer and keeps playback running', {}, async page => {
      await open(page)
      await page.getByRole('button', { name: 'Play Chaleya', exact: true }).first().click()
      await page.waitForFunction(() => !document.querySelector('[data-testid=root-audio]').paused)
      await page.getByRole('button', { name: 'Open full player', exact: true }).filter({ visible: true }).click()
      const sheet = page.locator('.full-player')
      await sheet.waitFor()
      assert.equal(await sheet.locator('[data-testid=guest-preview-pill-full]').count(), 0)
      assert.equal(await sheet.getByText('CLICK TO SEEK', { exact: true }).count(), 0)
      assert.equal(await sheet.getByRole('combobox', { name: 'Sleep timer' }).count(), 0)
      assert.equal(await sheet.getByRole('timer').count(), 0)
      await page.waitForTimeout(400)
      assert.equal(await page.locator('[data-testid=root-audio]').evaluate(audio => audio.paused), false)
    })
    await check('Mobile Back closes top overlay and UI dismissal returns history to its original state', {}, async page => {
      await page.setViewportSize({ width: 390, height: 844 })
      await open(page)
      await page.getByRole('button', { name: 'Play Chaleya', exact: true }).first().click()
      await page.waitForFunction(() => !document.querySelector('[data-testid=root-audio]').paused)
      await page.locator('.full-player').waitFor()
      await page.waitForFunction(() => history.state?.__echoOverlay?.stack.includes('full-player'))
      await page.goBack()
      await page.locator('.full-player').waitFor({state:'detached'})
      await page.waitForFunction(() => !history.state?.__echoOverlay)
      const original = await page.locator('[data-testid=root-audio]').elementHandle()
      const url = page.url()
      await page.evaluate(() => history.replaceState({ sentinel: 'original' }, ''))
      for (const viaBack of [true, false, true]) {
        await page.getByRole('button', { name: 'Open full player', exact: true }).filter({ visible: true }).click()
        await page.locator('.full-player').waitFor()
        await page.waitForFunction(() => history.state?.__echoOverlay?.stack.includes('full-player'))
        if (viaBack) await page.goBack()
        else await page.getByRole('button', { name: 'Close full player', exact: true }).click()
        await page.locator('.full-player').waitFor({ state: 'detached' })
        await page.waitForFunction(() => !history.state?.__echoOverlay)
        assert.equal(page.url(), url)
      }
      await page.getByRole('button', { name: 'Open full player', exact: true }).filter({ visible: true }).click()
      await page.locator('.full-player').getByRole('button', { name: 'Add to playlist', exact: true }).click()
      await page.locator('.es-modal-card').waitFor()
      await page.waitForFunction(() => history.state?.__echoOverlay?.stack.length === 2)
      await page.goBack()
      await page.locator('.es-modal-card').waitFor({ state: 'detached' })
      assert.equal(await page.locator('.full-player').isVisible(), true)
      await page.goBack()
      await page.locator('.full-player').waitFor({ state: 'detached' })
      await page.waitForFunction(() => !history.state?.__echoOverlay)
      // Mobile queue stays inside the player.
      await page.getByRole('button', { name: 'Open full player', exact: true }).filter({ visible: true }).click()
      await page.locator('.fp-queue-btn').click()
      await page.locator('.fp-queue').waitFor()
      assert.equal(await page.evaluate(()=>document.activeElement.id),'fp-tab-queue')
      await page.keyboard.press('ArrowLeft')
      await page.locator('#fp-tab-player[aria-selected=true]').waitFor()
      await page.goBack()
      await page.locator('.full-player').waitFor({state:'detached'})
      await page.waitForFunction(() => !history.state?.__echoOverlay)
      assert.deepEqual(await page.evaluate(() => history.state), { sentinel: 'original' })
      assert.equal(page.url(), url)
      assert.deepEqual(await page.locator('[data-testid=root-audio]').evaluate((audio, previous) => ({ same: audio === previous, paused: audio.paused }), original), { same: true, paused: false })
    })
    await check('memoized Home catalog does not execute on Queue, Shuffle or Repeat interactions', {}, async page => {
      await page.addInitScript(() => {
        window.__REACT_DEVTOOLS_GLOBAL_HOOK__ = { supportsFiber: true, renderers: new Map(),
          inject(renderer) { this.renderers.set(1, renderer); return 1 },
          onCommitFiberRoot: (_id, root) => { window.__testFiberRoot = root }, onScheduleFiberRoot() {}, onCommitFiberUnmount() {}, checkDCE() {} }
      })
      await open(page)
      await page.getByRole('button', { name: 'Play Chaleya', exact: true }).first().click()
      await page.waitForFunction(() => document.querySelector('[data-testid=root-audio]').currentTime > 1.5)
      await page.locator('.quick-card').first().waitFor()
      await page.evaluate(() => {
        function find(fiber) {
          if (!fiber) return null
          if (fiber.elementType?.displayName === 'HomeView' || fiber.type?.displayName === 'HomeView' || fiber.type?.name === 'HomeView') return fiber.type.type || fiber.type
          return find(fiber.child) || find(fiber.sibling)
        }
        window.__homeRenderFunction = find(window.__testFiberRoot.current)
      })
      const cdp = await page.context().newCDPSession(page)
      let renders = 0
      try {
        await cdp.send('Debugger.enable')
        const { result } = await cdp.send('Runtime.evaluate', { expression: 'window.__homeRenderFunction' })
        assert.equal(result.type, 'function')
        const { breakpointId } = await cdp.send('Debugger.setBreakpointOnFunctionCall', { objectId: result.objectId })
        cdp.on('Debugger.paused', () => { renders++; cdp.send('Debugger.resume').catch(() => {}) })
        await page.locator('[data-testid=queue-btn]').click()
        await page.locator('[data-testid=solo-queue-drawer]').waitFor()
        await page.getByRole('button', { name: 'Close queue', exact: true }).click()
        await page.locator('[data-testid=shuffle-btn]').click()
        await page.locator('[data-testid=repeat-btn]').click()
        await cdp.send('Debugger.removeBreakpoint', { breakpointId })
        assert.equal(renders, 0, 'Home catalog rerendered for unrelated playback UI settings')
      } finally { await cdp.detach() }
    })
    for(const mobile of [false,true]) await check('Phase D '+(mobile?'Mobile':'Desktop')+' glass navigation, stable message popup and player identity',{},async page=>{
      await page.setViewportSize(mobile?{width:390,height:844}:{width:1440,height:900})
      await open(page)
      if(mobile){assert.deepEqual(await page.locator('.mobile-bottom-bar>button').evaluateAll(items=>items.map(item=>item.getAttribute('aria-label'))),['Open navigation','Search','Home','Rooms','Public lounge','Library','Notifications']);assert.equal(await page.locator('.sidebar').isVisible(),false)}
      if(process.env.ECHOSYNC_SCREENSHOTS)await page.screenshot({path:'performance-results.local/phase-d-home-'+(mobile?'mobile':'desktop')+'.png'})
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true)
      assert.ok(await page.locator('.quick-picks-section').evaluate(el=>el.getBoundingClientRect().top)<(mobile?650:900),'Quick picks pushed below first screen')
      await page.getByRole('button',{name:'Play Chaleya',exact:true}).first().click()
      await page.waitForFunction(()=>!document.querySelector('[data-testid=root-audio]').paused)
      const audio=await page.locator('[data-testid=root-audio]').elementHandle()
      assert.equal(await page.locator('.player-dock .guest-preview-pill').count(),0)
      if(mobile){assert.equal(await page.locator('.mobile-mini').evaluate(el=>el.offsetHeight),58);await page.locator('.mobile-mini').getByRole('button',{name:'Next track'}).waitFor()}
      else {assert.ok(await page.locator('.player-dock').evaluate(el=>el.offsetHeight>0 && el.offsetHeight<=96));assert.equal(await page.locator('.player-dock').getByRole('button',{name:'Open lyrics',exact:true}).count(),0);await page.locator('.player-dock').getByRole('button',{name:/Up Next queue/}).waitFor();await page.locator('.player-dock').getByRole('button',{name:'Expand player',exact:true}).waitFor()}
      if (mobile) await page.getByRole('button',{name:'Close full player',exact:true}).click()
      await page.locator(mobile?'[data-testid=lounge-mobile-btn]':'.studio-rail [aria-label="Public lounge"]').click()
      const input=page.getByRole('textbox',{name:'Public Lounge message'});await input.fill('Phase D layout invariant');await page.getByRole('button',{name:'Send Lounge message',exact:true}).click()
      const row=page.locator('[data-testid=lounge-message]').filter({hasText:'Phase D layout invariant'});await row.waitFor()
      const before=await row.boundingBox();await row.hover();const after=await row.boundingBox();assert.ok(Math.abs(after.height-before.height)<0.5)
      await row.getByRole('button',{name:'Lounge message options'}).click();const menu=page.getByRole('menu',{name:'Message actions'});await menu.waitFor();assert.deepEqual(await menu.locator('.message-reaction-row>button').allTextContents(),['❤️','🔥','👏','😂','😮','👍','😢']);await menu.getByRole('menuitem',{name:'View channel'}).waitFor();const pos=await menu.boundingBox();assert.ok(pos.x>=0 && pos.x+pos.width<=(mobile?390:1440));assert.ok(Math.abs((await row.boundingBox()).height-before.height)<0.5)
      await menu.getByRole('menuitem',{name:'Reply',exact:false}).click();await page.locator('.lounge-composer .reply-bar').waitFor()
      await row.getByRole('button',{name:'Lounge message options'}).click();await page.getByRole('menuitem',{name:'View channel'}).click();const channel=page.getByTestId('user-profile');await channel.waitFor();await page.getByTestId('profile-back').click();await page.locator('.stage').waitFor({state:'visible'});await page.locator(mobile?'[data-testid=lounge-mobile-btn]':'.studio-rail [aria-label="Public lounge"]').click();await page.locator('[data-testid=lounge-message]').filter({hasText:'Phase D layout invariant'}).waitFor()
      await page.evaluate(()=>{const peer=new BroadcastChannel('echosync-room-sync');peer.postMessage({type:'lounge-message',sender:'peer-test',message:{id:'phase-d-peer',author:'peer-test',userName:'Peer Listener',authorHandle:'peer',text:'Phase D other bubble',time:'12:00',reactions:[]}});setTimeout(()=>peer.close(),100)})
      const other=page.locator('[data-testid=lounge-message]').filter({hasText:'Phase D other bubble'});await other.waitFor();assert.equal(await other.locator('.avatar').evaluate(el=>el.offsetWidth),28);assert.equal(await other.locator('.msg-author button').textContent(),'@peer');const otherHeight=await other.evaluate(el=>el.offsetHeight);await other.hover();assert.equal(await other.evaluate(el=>el.offsetHeight),otherHeight)
      assert.equal(await page.locator('[data-testid=root-audio]').evaluate((node,old)=>node===old,audio),true)
      assert.equal(await page.locator('[data-testid=root-audio]').evaluate(node=>node.paused),false)
      if(process.env.ECHOSYNC_SCREENSHOTS)await page.screenshot({path:'performance-results.local/phase-d-'+(mobile?'mobile':'desktop')+'.png'})
    })
    await check('Phase D live voice sends actual microphone bytes, mutes and leaves cleanly',{},async page=>{
      await page.addInitScript(()=>{const Native=BroadcastChannel;window.__voiceEvents=[];window.__voicePeer=new Native('echosync-room-sync');window.__voicePeer.onmessage=event=>{if(event.data.type.startsWith('voice-'))window.__voiceEvents.push({type:event.data.type,bytes:event.data.chunk?.byteLength||0})};const original=navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);navigator.mediaDevices.getUserMedia=async options=>{window.__voiceStream=await original(options);return window.__voiceStream}})
      await open(page);await open.room(page);await page.locator('.room-head').waitFor();await page.locator('.chat-live-mic').waitFor()
      assert.equal(await page.getByRole('button',{name:'Duck test',exact:true}).count(),0)
      await page.getByRole('button',{name:'Join Voice',exact:true}).click();await page.getByRole('button',{name:'Mute Mic',exact:true}).waitFor();await page.waitForFunction(()=>window.__voiceEvents.some(e=>e.type==='voice-chunk'&&e.bytes>120))
      await page.getByRole('button',{name:'Mute Mic',exact:true}).click();assert.equal(await page.evaluate(()=>window.__voiceStream.getAudioTracks().every(t=>!t.enabled)),true)
      await page.getByRole('button',{name:'Unmute Mic',exact:true}).click();assert.equal(await page.evaluate(()=>window.__voiceStream.getAudioTracks().every(t=>t.enabled)),true)
      await page.getByRole('button',{name:'Leave Voice',exact:true}).click();assert.equal(await page.evaluate(()=>window.__voiceStream.getTracks().every(t=>t.readyState==='ended')),true);await page.getByRole('button',{name:'Join Voice',exact:true}).waitFor();await page.waitForFunction(()=>window.__voiceEvents.some(e=>e.type==='voice-live-stop'))
    })
    for(const width of [320,390,1440])await check('Phase 25 radio and supermix '+width,{},async page=>{
      await page.setViewportSize({width,height:820})
      await page.addInitScript(()=>{localStorage.removeItem('echosync_remember_user_id');sessionStorage.removeItem('echosync_active_user_id')})
      await page.route('**/api/ytmusic?*',route=>{
        const action=new URL(route.request().url()).searchParams.get('action')
        if (!['charts','radio'].includes(action))return route.fallback()
        const songs=Array.from({length:action==='charts'?44:12},(_,i)=>({videoId:action.slice(0,4)+String(i).padStart(7,'0'),title:action+' Melody '+i,artist:'Studio '+i,duration:180}))
        return route.fulfill({json:{songs}})
      })
      await page.goto(APP_URL)
      page.setDefaultTimeout(6500)
      await page.locator('.mix-count b').filter({hasText:'44'}).waitFor()
      const radio = page.getByRole('button',{name:'Artist & similar'})
      assert.ok(await radio.evaluate(button=>button.scrollWidth<=button.clientWidth+1 && button.getBoundingClientRect().bottom<=button.closest('.mix-panel').getBoundingClientRect().bottom+1),'Radio action overflow')
      await radio.click()
      await page.waitForFunction(()=>Number(document.querySelector('.queue-count-badge')?.textContent)>5 || document.body.textContent.includes('12 more tracks'),null,{timeout:5500})
      await page.waitForFunction(()=>!document.querySelector('[data-testid=root-audio]').paused,null,{timeout:6000})
    })
    await check('Phase 25 history and settings',{},async page=>{
      await page.addInitScript(()=>{window.micCalls=0;navigator.mediaDevices.getUserMedia=async()=>{window.micCalls++;throw Error('Unexpected mic')}})
      await open(page)
      page.setDefaultTimeout(5000)
      const dock=page.locator('.dock-copy-title').first()
      for(const title of ['Kesariya','Chaleya']){
        await page.getByRole('button',{name:'Play '+title,exact:true}).first().click()
        await dock.filter({hasText:title}).waitFor()
      }
      await page.getByTestId('root-audio').evaluate(audio=>{audio.currentTime=8;audio.dispatchEvent(new Event('timeupdate'))})
      await page.getByRole('button',{name:'Previous track',exact:true}).click()
      await dock.filter({hasText:'Kesariya'}).waitFor()
      assert.equal(await page.evaluate(()=>window.micCalls),0)
      await page.locator('.studio-rail [data-menu]').click()
      await page.locator('button[aria-label="Settings"]:visible').first().click()
      await page.getByText('Audio & playback',{exact:true}).click()
      await page.locator('.settings-body select').selectOption('saver')
      await page.reload()
      await page.locator('.studio-rail [data-menu]').click()
      await page.locator('button[aria-label="Settings"]:visible').first().click()
      await page.getByText('Audio & playback',{exact:true}).click()
      assert.equal(await page.locator('.settings-body select').inputValue(),'saver')
    })
    for(const width of [390,1440])for(const chorus of [false,true])await check('Phase 28 guest preview '+width+(chorus?' chorus':' fallback'),{},async page=>{
      await page.setViewportSize({width,height:820})
      await page.route('**/lrclib.net/**',route=>route.fulfill({json:chorus?{syncedLyrics:'[00:40]Fixture Alpha\n[00:45]Fixture Beta\n[01:30]Fixture Alpha\n[01:35]Fixture Beta'}:{}}))
      const start=chorus?40:75
      await page.addInitScript(()=>{localStorage.removeItem('echosync_remember_user_id');sessionStorage.removeItem('echosync_active_user_id')})
      await page.goto(APP_URL,{waitUntil:'domcontentloaded'});await page.locator('.stage').waitFor({state:'visible'});await page.getByRole('button',{name:'Play Kesariya',exact:true}).first().click();await page.waitForFunction(()=>!document.querySelector('[data-testid=root-audio]').paused)
      assert.equal(await page.locator('.player-dock .guest-preview-pill').count(),0)
      await page.waitForFunction(t=>{const a=document.querySelector('[data-testid=root-audio]');return a.currentTime>=t && a.currentTime<t+4},start,{timeout:4000})
      await page.locator('[data-testid=root-audio]').evaluate((audio,t)=>{audio.currentTime=t+29.5;audio.dispatchEvent(new Event('timeupdate'))},start)
      await page.waitForFunction(()=>document.querySelector('[data-testid=root-audio]').paused,null,{timeout:4000})
      await page.getByText('Preview ended. Sign in to hear the full song.').waitFor({timeout:3500})
      assert.equal(await page.getByTestId('preview-ended-card').count(),0)
    })
    await require('./product-completion-verify.cjs')({check,open})
    await require('./iframe-fallback-verify.cjs')({browser,check,open})
    await require('./production-overhaul-verify.cjs')({check,open})
    await require('./overhaul-verify.cjs')({browser,check,open,APP_URL})
    assert.ok(passed + failed, 'No browser tests matched')
    assert.equal(failed, 0, 'Browser failures: '+failed)
    console.log(`Application browser integrity: ${passed} checks passed`)
  } finally { await browser.close() }
})().catch(error => { console.error(error); process.exitCode = 1 })
