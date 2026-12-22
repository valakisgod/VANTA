/* VANTA public app shell only. Never cache API responses or account data. */
const CACHE='vanta-shell-v1';
const ROOT=new URL(self.registration.scope);
const HOME=new URL('index.html',ROOT).href;
const FILES=['index.html','manifest.json','icons/icon-512.png','icons/icon-192.png','icons/favicon-32.png','icons/apple-touch-icon.png','icons/icon.svg'];
const ALLOWED=new Set(FILES.map(p=>new URL(p,ROOT).href));
self.addEventListener('install',event=>{
  event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(FILES.map(p=>new Request(new URL(p,ROOT),{cache:'reload'})))));
});
self.addEventListener('activate',event=>{
  event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('vanta-shell-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim()));
});
self.addEventListener('fetch',event=>{
  const req=event.request;
  if(req.method!=='GET')return;
  const url=new URL(req.url);
  const navigation=req.mode==='navigate'&&(url.href===ROOT.href||url.href===HOME);
  if(!navigation&&!ALLOWED.has(url.href))return;
  const key=navigation?HOME:url.href;
  const update=caches.open(CACHE).then(async cache=>{
    const response=await fetch(req,{cache:'no-cache'});
    if(response.ok&&response.type==='basic'&&!response.redirected)await cache.put(key,response.clone());
    return response;
  });
  // Cached shell opens immediately; refresh it for the next launch.
  event.waitUntil(update.then(()=>{},()=>{}));
  event.respondWith(caches.open(CACHE).then(async cache=>(await cache.match(key))||update));
});
