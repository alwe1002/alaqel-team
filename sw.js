/* الصفحة من الإنترنت أولاً ليظهر آخر خبر، والنسخة المحفوظة عند انقطاعه. الصور تُحفظ لأن أسماءها لا تتكرر. */
const C='alaqel-v1',MAX=80;
self.addEventListener('install',e=>e.waitUntil(caches.open(C).then(c=>c.addAll(['./','logo.png','manifest.webmanifest'])).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(n=>n.startsWith('alaqel-')&&n!==C).map(n=>caches.delete(n)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{
 const q=e.request,u=new URL(q.url);
 if(q.method!=='GET'||u.origin!==location.origin)return;
 if(q.mode==='navigate'){e.respondWith(fetch(q).then(r=>{if(r.ok&&/\/(index\.html)?$/.test(u.pathname)){const x=r.clone();e.waitUntil(caches.open(C).then(c=>c.put('./',x)))}return r}).catch(()=>caches.match('./')));return}
 if(/\/images\//.test(u.pathname))e.respondWith(caches.open(C).then(async c=>{const h=await c.match(q);if(h)return h;const r=await fetch(q);if(r.ok){await c.put(q,r.clone());const k=(await c.keys()).filter(x=>x.url.includes('/images/'));for(const x of k.slice(0,Math.max(0,k.length-MAX)))await c.delete(x)}return r}));
});
