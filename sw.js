// Keep large, optional stem models across shell upgrades.
const C='ps8-v81', M='ps8-stems';
const SHELL=['./library-worker.js','./','./index.html','./manifest.webmanifest','./icon-180.png','./icon-192.png','./icon-512.png','./packs/packs.json','./vendor/lame.min.js'];
self.addEventListener('install',event=>{
 event.waitUntil(caches.open(C).then(cache=>cache.addAll(SHELL)).then(()=>self.skipWaiting()));
});
self.addEventListener('activate',event=>{
 event.waitUntil((async()=>{
  const names=await caches.keys();
  await Promise.all(names.filter(key=>/^ps8-v[0-9]+$/.test(key)&&key!==C).map(key=>caches.delete(key)));
  await self.clients.claim();
 })());
});
self.addEventListener('fetch',event=>{
 const req=event.request;
 if(req.method!=='GET'||req.headers.has('range'))return;
 const nav=req.mode==='navigate';
 // Opening another document (e.g. a licence) must not replace the offline app.
 if(nav){
  const page=new URL(req.url);
  page.search=page.hash='';
  const root=self.registration.scope;
  if(page.href!==root&&page.href!==new URL('index.html',root).href)return;
 }
 const fresh=nav||/packs[.]json([?]|$)/.test(req.url);
 const key=nav?'./index.html':req;
 const name=req.url.includes('/stems/')?M:C;
 event.respondWith((async()=>{
  const cache=await caches.open(name);
  if(!fresh){
   const saved=await cache.match(key);
   if(saved)return saved;
  }
  let response;
  try{response=await fetch(req,fresh?{cache:'no-cache'}:{})}
  catch(err){const saved=await cache.match(key);if(saved)return saved;throw err}
  if(response.ok||response.type==='opaque'){
   const save=cache.put(key,response.clone()).catch(()=>{});
   event.waitUntil(save);
  }
  return response;
 })());
});
