const C='ps8-v67',M='ps8-stems',SHELL=['./','./index.html','./manifest.webmanifest','./icon-180.png','./icon-192.png','./icon-512.png'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(C).then(c=>c.addAll(SHELL)));self.skipWaiting()});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==C&&x!==M).map(x=>caches.delete(x)))));self.clients.claim()});
self.addEventListener('fetch',e=>{
 const q=e.request;if(q.method!=='GET')return;
 if(q.mode==='navigate'){e.respondWith(fetch(q,{cache:'no-cache'}).then(r=>{const c=r.clone();caches.open(C).then(x=>x.put('./index.html',c));return r}).catch(()=>caches.match('./index.html')));return}
 if(/packs\.json(\?|$)/.test(q.url)){e.respondWith(fetch(q,{cache:'no-cache'}).then(r=>{if(r.ok){const c=r.clone();caches.open(C).then(x=>x.put(q,c))}return r}).catch(()=>caches.match(q)));return}
 const k=q.url.includes('/stems/')?M:C;
 e.respondWith(caches.match(q).then(h=>h||fetch(q).then(r=>{if(r.ok||r.type==='opaque'){const c=r.clone();caches.open(k).then(x=>x.put(q,c))}return r})));
});
