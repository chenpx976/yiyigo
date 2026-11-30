import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const scope='https://example.test/yiyigo/',prefix=`yiyigo:${scope}:`;
class MemoryCache {
 entries=new Map<string,Response>();failPut=false;
 async match(key:string|Request){return this.entries.get(typeof key==='string'?key:key.url)?.clone();}
 async put(key:string|Request,response:Response){if(this.failPut)throw Error('quota');this.entries.set(typeof key==='string'?key:key.url,response.clone());}
 async keys(){return [...this.entries.keys()].map(url=>new Request(url));}
 async delete(key:string|Request){return this.entries.delete(typeof key==='string'?key:key.url);}
}
function worker(){
 // The VM boundary deliberately models the browser's untyped event dispatch.
 const handlers=new Map<string,(event:any)=>void>(),stores=new Map<string,MemoryCache>();
 const cache=async(name:string)=>{if(!stores.has(name))stores.set(name,new MemoryCache());return stores.get(name)!;};
 const state={clients:[{url:scope}],network:true};
 runInNewContext(readFileSync(new URL('../scripts/sw-template.js',import.meta.url),'utf8').replace('__VERSION__','"new"').replace('__FILES__','["index.html","assets/current.js"]'),{
  URL,Request,Response,Set,
  self:{registration:{scope},clients:{matchAll:async()=>state.clients,claim:async()=>{}},addEventListener:(name:string,handler:(event:any)=>void)=>handlers.set(name,handler)},
  caches:{open:cache,keys:async()=>[...stores.keys()],delete:async(name:string)=>stores.delete(name)},
  fetch:async()=>{if(!state.network)throw Error('offline');return new Response('(;SZ[9])');},
 });
 return {state,stores,cache,
  async activate(){let promise:Promise<unknown>|undefined;handlers.get('activate')!({waitUntil:(value:Promise<unknown>)=>promise=value});await promise;},
  async fetch(path:string){let promise:Promise<Response>|undefined;handlers.get('fetch')!({request:new Request(scope+path),respondWith:(value:Promise<Response>)=>promise=value});return promise;},
 };
}
test('online SGF remains available when writing its cache exceeds quota',async()=>{
 const sw=worker();(await sw.cache(prefix+'games')).failPut=true;
 const response=await sw.fetch('games/new.sgf');assert.equal(response?.status,200);assert.equal(await response?.text(),'(;SZ[9])');
});
test('online SGF remains fresh instead of reverting to stale cache on quota failure',async()=>{
 const sw=worker(),cache=await sw.cache(prefix+'games');await cache.put(scope+'games/new.sgf',new Response('old'));cache.failPut=true;
 assert.equal(await (await sw.fetch('games/new.sgf'))?.text(),'(;SZ[9])');
});
test('updating one of several open windows preserves old hashed assets offline',async()=>{
 const sw=worker();sw.state.clients=[{url:scope},{url:scope+'index.html'}];
 await (await sw.cache(prefix+'old')).put(scope+'assets/previous.js',new Response('old code'));
 await sw.cache('unrelated-app');await sw.activate();sw.state.network=false;
 assert.equal(await (await sw.fetch('assets/previous.js'))?.text(),'old code');assert.ok(sw.stores.has('unrelated-app'));
});
test('single-window activation cleans only this application old versions',async()=>{
 const sw=worker();for(const key of [prefix+'old',prefix+'new',prefix+'games','unrelated-app'])await sw.cache(key);
 await sw.activate();assert.equal(sw.stores.has(prefix+'old'),false);assert.ok(sw.stores.has(prefix+'games'));assert.ok(sw.stores.has('unrelated-app'));
});
