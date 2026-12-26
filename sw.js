/* Generated at build time. No CDN or external requests are cached. */
const VERSION = "cb736c231154683b";
const FILES = ["assets/CanvasPool-CKS4Uce1.js","assets/CanvasRenderer-BynrBqYI.js","assets/CanvasRenderer-Z0t2aJqe.js","assets/RenderTargetSystem-Bh6OvD12.js","assets/WebGLRenderer-CIOW0Zdz.js","assets/WebGLRenderer-Dq-WVgUH.js","assets/WebGPURenderer-CWMKvJtO.js","assets/WebGPURenderer-vGJASFem.js","assets/bot.worker-BeMgq33B.js","assets/browserAll-D5PjyL29.js","assets/canvasUtils-CQKG2nea.js","assets/getTexelRangeRects-CEXaGoQH.js","assets/getTextureBatchBindGroup-DpA_MlHY.js","assets/index-Z8MVVoWF.js","assets/index-bfnijyOx.css","assets/init-DVKz1VSS.js","assets/init-xQkMRtoW.js","assets/webworkerAll-CKNPRZxN.js","icons/apple-touch-icon.png","icons/icon-192.png","icons/icon-512.png","icons/maskable-512.png","index.html","manifest.webmanifest"];
const PREFIX = `yiyigo:${self.registration.scope}:`;
const SHELL = PREFIX + VERSION;
const ENGINE = PREFIX + 'engine-v1';
const GAMES = PREFIX + 'games';
const absolute = path => new URL(path, self.registration.scope).href;
const assets = new Set(FILES.map(absolute));
self.addEventListener('install', event => {
  event.waitUntil(caches.open(SHELL).then(cache => cache.addAll(FILES.map(path => new Request(absolute(path), {cache:'reload'})))));
});
self.addEventListener('activate', event => {
  event.waitUntil((async()=>{
    // A second tab may still execute an older entry point and lazy-load its chunks.
    // Keep those shells until a later activation with at most one application tab.
    const windows=(await self.clients.matchAll({type:'window',includeUncontrolled:true})).filter(client=>client.url.startsWith(self.registration.scope));
    if(windows.length<=1)for(const key of await caches.keys())if(key.startsWith(PREFIX)&&key!==SHELL&&key!==GAMES&&key!==ENGINE)await caches.delete(key);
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
  }else if(/^(ai\/g170-b(6|10|15|20)-v2\.onnx|assets\/ort-wasm-[^/]+\.(wasm|mjs))$/.test(relative)){
    event.respondWith((async()=>{
      if(request.cache==="reload")return fetch(request);
      let cache;
      try {
        cache=await caches.open(ENGINE);
        const cached=await cache.match(request,{ignoreVary:true});
        if(cached)return cached;
      } catch { /* Continue without offline storage. */ }
      const response=await fetch(request);
      if(response.ok)try{await cache?.put(request,response.clone());}catch{/* Quota exceeded. */}
      return response;
    })());
  }else if(assets.has(url.href)||relative.startsWith('assets/')){
    event.respondWith((async()=>{
      try{
        const current=await (await caches.open(SHELL)).match(request,{ignoreVary:true});if(current)return current;
        for(const key of await caches.keys())if(key.startsWith(PREFIX)&&key!==SHELL&&key!==GAMES&&key!==ENGINE){
          const previous=await (await caches.open(key)).match(request,{ignoreVary:true});if(previous)return previous;
        }
      }catch{/* Cache storage failure must not block an online resource. */}
      return fetch(request);
    })());
  }else if(/^games\/[^/]+\.sgf$/.test(relative)){
    event.respondWith((async()=>{
      let cache;
      try{cache=await caches.open(GAMES);}catch{/* Online reading remains available. */}
      const cached=async()=>{try{return await cache?.match(request);}catch{return undefined;}};
      let response;
      try{response=await fetch(request);}
      catch{return await cached()||new Response('棋谱尚未离线保存，请联网后打开一次。',{status:503,headers:{'X-Yiyigo-Offline':'missing'}});}
      if(!response.ok)return await cached()||response;
      try{
        await cache?.put(request,response.clone());
        const keys=await cache?.keys();if(keys?.length>24)await cache.delete(keys[0]);
      }catch{/* A successful network response must survive quota/write failures. */}
      return response;
    })());
  }
});
