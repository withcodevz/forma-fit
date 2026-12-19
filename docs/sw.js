
const prefix='forma-'+self.registration.scope
const cacheName=prefix+'78033b5d00291612'
const files=["apple.png","dumbbell.webp","icon192.png","icon512.png","index-91c87dcbfe3b.css","index-c2a9b5167578.js","index.html","logo.svg","manifest.webmanifest","manrope-cyrillic-wght-normal-DfGDO6bq.woff2","manrope-latin-wght-normal-B6Sd7_ZV.woff2","unbounded-latin-wght-normal-D5afBTBx.woff2"]
self.addEventListener('install', e=>e.waitUntil(caches.open(cacheName).then(c=>c.addAll(files)).then(()=>self.skipWaiting())))
self.addEventListener('activate',e=>e.waitUntil((async()=>{
 for (const name of await caches.keys())if(name.startsWith(prefix)&&name!==cacheName)await caches.delete(name)
 await self.clients.claim()
})()))
self.addEventListener('fetch', e=>{
 if(!e.request.url.startsWith(self.registration.scope)||e.request.method!=='GET')return
 e.respondWith((async()=>{
 const cache=await caches.open(cacheName)
 if(e.request.mode==='navigate'){
 try{const r=await fetch(e.request,{cache:'no-cache'});if(r.ok)return r}catch{}
 return await cache.match('index.html')||Response.error()
 }
 return await cache.match(e.request,{ignoreVary:true})||fetch(e.request)
 })())
})