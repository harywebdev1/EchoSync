self.addEventListener('notificationclick',event=>{
  event.notification.close()
  event.waitUntil((async()=>{
    const tabs=await self.clients.matchAll({type:'window',includeUncontrolled:true})
    const tab=tabs.find(client=>client.visibilityState==='visible')||tabs[0]
    if(!tab)return self.clients.openWindow('/')
    await tab.focus()
    tab.postMessage({type:'echo-open-chat',roomId:event.notification.data?.roomId})
  })())
})
