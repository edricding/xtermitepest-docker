// Only public, credential-free launch assets. Bump the cache when changing the launcher.
const cacheName='xt-field-launch-glass205';
const assets=['/field/','/field/setup.js?v=glass205','/field/login.js?v=glass205',
 '/field/launch.css?v=glass205','/field/login.css?v=184','/field/x-liquid.webp?v=205','/field/x-still.svg?v=205'];
self.addEventListener('install',event=>event.waitUntil((async()=>{
 const store=await caches.open(cacheName);
 await store.addAll(assets.map(path=>new Request(path,{credentials:'omit',cache:'reload',redirect:'error'})));
 await self.skipWaiting();
})()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{
 for(const key of await caches.keys()){
  if(key.startsWith('xt-field-launch-')&&key!==cacheName)await caches.delete(key);
 }
 await self.clients.claim();
})()));
self.addEventListener('fetch',event=>{
 const req=event.request,url=new URL(req.url);
 if(req.method!=='GET'||url.origin!==location.origin)return;
 const key=req.mode==='navigate'&&url.pathname==='/field/'?'/field/':url.pathname+url.search;
 if(!assets.includes(key))return;
 event.respondWith(caches.open(cacheName).then(store=>store.match(key)).then(hit=>hit||fetch(req)));
});
