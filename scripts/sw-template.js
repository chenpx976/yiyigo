/* Generated at build time. No CDN or external requests are cached. */
const VERSION = __VERSION__;
const FILES = __FILES__;
const PREFIX = `yiyigo:${self.registration.scope}:`;
const SHELL = PREFIX + VERSION;
const GAMES = PREFIX + 'games';
const absolute = path => new URL(path, self.registration.scope).href;
const assets = new Set(FILES.map(absolute));
self.addEventListener('install', event => {
  event.waitUntil(caches.open(SHELL).then(cache => cache.addAll(FILES.map(path => new Request(absolute(path), {cache:'reload'})))));
});
self.addEventListener('activate', event => {
  event.waitUntil((async()=>{
    for(const key of await caches.keys())if(key.startsWith(PREFIX)&&key!==SHELL&&key!==GAMES)await caches.delete(key);
    await self.clients.claim();
  })());
});
self.addEventListener('message', event => {
  if(event.data?.type==='ACTIVATE_UPDATE')void self.skipWaiting();
});
self.addEventListener('fetch', event => {
  const request=event.request,url=new URL(request.url),scope=new URL(self.registration.scope);
  if(request.method!=='GET'||url.origin!==scope.origin||!url.pathname.startsWith(scope.pathname))return;
  const relative=url.pathname.slice(scope.pathname.length);
  if(request.mode==='navigate'&&(relative===''||relative==='index.html')){
    event.respondWith(caches.open(SHELL).then(cache=>cache.match(absolute('index.html'))).then(cached=>cached||fetch(request)));
  }else if(assets.has(url.href)){
    event.respondWith(caches.open(SHELL).then(cache=>cache.match(request)).then(cached=>cached||fetch(request)));
  }else if(/^games\/[^/]+\.sgf$/.test(relative)){
    event.respondWith((async()=>{
      const cache=await caches.open(GAMES);
      try{
        const response=await fetch(request);
        if(response.ok){await cache.put(request,response.clone());const keys=await cache.keys();if(keys.length>24)await cache.delete(keys[0]);return response;}
        return await cache.match(request)||response;
      }catch{return await cache.match(request)||new Response('棋谱尚未离线保存，请联网后打开一次。',{status:503,headers:{'X-Yiyigo-Offline':'missing'}});}
    })());
  }
});
