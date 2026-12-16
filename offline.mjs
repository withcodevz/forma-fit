import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
const files = readdirSync("docs", { recursive: true, withFileTypes: true })
  .filter((f) => f.isFile() && f.name !== "sw.js" && f.name !== ".nojekyll")
  .map((f) => (f.parentPath.endsWith("assets") ? "assets/" + f.name : f.name))
  .sort();
const digest = createHash("sha256");
for (const file of files)
  digest.update(file).update(readFileSync("docs/" + file));
writeFileSync("docs/.nojekyll", "");
writeFileSync(
  "docs/sw.js",
  `
const prefix='forma-'+self.registration.scope
const cacheName=prefix+'${digest.digest("hex").slice(0, 16)}'
const files=${JSON.stringify(files)}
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
})`,
);
