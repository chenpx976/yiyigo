import { choose } from "./menu.mjs";
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,extname} from 'node:path';
import {chromium} from 'playwright';
import {idleProbe} from './idle-probe.mjs';

// Real production build served beneath the same kind of subpath as GitHub Pages.
test('reply lessons, impact sound and PWA offline/update lifecycle', {timeout:120000},async t=>{
 let revision=0,failIcon=false;
 const root=resolve('dist');
 const server=createServer(async(req,res)=>{
  try{
   const path=new URL(req.url,'http://localhost').pathname;
   if(!path.startsWith('/yiyigo/')){res.writeHead(404).end();return;}
   const name=path.slice('/yiyigo/'.length)||'index.html',file=resolve(root,name);
   if(!file.startsWith(root+'/')){res.writeHead(403).end();return;}
   if(failIcon&&name==='icons/maskable-512.png'){res.writeHead(503).end();return;}
   let body=await readFile(file);
   if(name==='sw.js'&&revision)body=Buffer.from(body.toString().replace(/const VERSION = "([^"]+)";/,`const VERSION = "$1-qa${revision}";`));
   const mime={'.html':'text/html','.js':'text/javascript','.css':'text/css','.webmanifest':'application/manifest+json','.png':'image/png','.sgf':'application/x-go-sgf'};
   res.writeHead(200,{'Content-Type':mime[extname(file)]||'application/octet-stream','Cache-Control':'no-store'}).end(body);
  }catch{res.writeHead(404).end();}
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));t.after(()=>new Promise(resolve=>server.close(resolve)));
 const browser=await chromium.launch({args:['--use-angle=metal']});t.after(()=>browser.close());
 const context=await browser.newContext({viewport:{width:1280,height:960},reducedMotion:'reduce'});
 const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.addInitScript(idleProbe);
 await page.addInitScript(()=>{
  window.audioStarts=[];
  const original=AudioBufferSourceNode.prototype.start;
  AudioBufferSourceNode.prototype.start=function(...args){window.audioStarts.push(this.buffer?.duration);return original.apply(this,args);};
 });
 const url=`http://127.0.0.1:${server.address().port}/yiyigo/`;
 await page.goto(url);await page.waitForSelector('#board[data-stone-count]');
 await page.waitForFunction(()=>navigator.serviceWorker.controller);
 await page.waitForFunction(()=>document.querySelector('#pwa-status').textContent.includes('离线资源已准备好'));
 await page.click('.header-tools [data-dialog="settings-dialog"]');await page.click("[data-section=general]");
 assert.match(await page.locator('#app-version').textContent(),/^\d{4}\.\d{2}\.\d{2} \d{2}:\d{2}:\d{2}$/);
 await page.click('#pwa-check');
 await page.waitForFunction(()=>document.querySelector('#pwa-update-status').textContent.includes('最新版本'));
 assert.equal(await page.locator('#pwa-update').isVisible(),false);
 await page.screenshot({path:'artifacts/pwa-settings-desktop.png',fullPage:true});
 await context.setOffline(true);await page.click('#pwa-check');
 assert.match(await page.locator('#pwa-update-status').textContent(),/当前离线/);
 await context.setOffline(false);await page.keyboard.press('Escape');
 const cdp=await context.newCDPSession(page);
 const manifest=await cdp.send('Page.getAppManifest');assert.deepEqual(manifest.errors,[]);
 const installability=await cdp.send('Page.getInstallabilityErrors');assert.deepEqual(installability.installabilityErrors,[]);
 const meta=await page.evaluate(async()=>{
  const manifest=await (await fetch('manifest.webmanifest')).json();
  const icons=await Promise.all(manifest.icons.map(async icon=>{const image=new Image();image.src=icon.src;await image.decode();return [image.width,image.height];}));
  const keys=await caches.keys(),cache=await caches.open(keys.find(k=>!k.endsWith(':games')&&!k.endsWith(':engine-v1')));
  return {scope:(await navigator.serviceWorker.ready).scope,icons,files:(await cache.keys()).map(r=>r.url)};
 });
 assert.equal(meta.scope,url);assert.deepEqual(meta.icons,[[192,192],[512,512],[512,512]]);
 assert.ok(meta.files.some(file=>file.includes('bot.worker')),'offline shell includes bot worker');
 // Actual Web Audio source starts: toggle preview, legal move, but never pass/inspect/mute.
 await page.click('#sound');await page.waitForFunction(()=>audioStarts.length===1);
 await page.locator('.intersection').nth(0).click();await page.waitForFunction(()=>audioStarts.length===2);
 await page.click('#pass');await page.locator('.intersection').nth(0).click();
 assert.equal(await page.evaluate(()=>audioStarts.length),2);
 assert.ok((await page.evaluate(()=>audioStarts)).every(duration=>duration>=.16&&duration<.161));
 await page.click('#sound');await page.locator('.intersection').nth(1).click();assert.equal(await page.evaluate(()=>audioStarts.length),2);
 const saved=await page.evaluate(()=>localStorage.getItem('yiyigo-v1'));
 for(let index=0;index<3;index++){
  if(await page.isVisible('#coach-close'))await page.click('#coach-close');await page.click('[data-dialog="insight-dialog"]');await page.click(`[data-eye-lesson="${index}"]`);await page.click('#lesson-line-start');
  assert.equal(await page.locator('#board').getAttribute('data-lesson-step'),'0');assert.equal(await page.locator('#lesson-line-prev').isDisabled(),true);
  for(let step=1;step<=7;step++){
   await page.click('#lesson-line-next');assert.equal(await page.locator('#board').getAttribute('data-lesson-step'),String(step));
   if(step===6)assert.match(await page.locator('#lesson-line-note').textContent(),/提掉/);
  }
  assert.equal(await page.locator('#lesson-line-next').isDisabled(),true);
  assert.equal(await page.evaluate(()=>localStorage.getItem('yiyigo-v1')),saved);
  await page.waitForTimeout(350);await page.screenshot({path:`artifacts/eyes-replies-${index}.png`,fullPage:true});
  await page.click('#lesson-line-prev');await page.click('#lesson-line-reset');
  assert.equal(await page.locator('#board').getAttribute('data-lesson-step'),'0');
  await page.click('#lesson-line-exit');assert.equal(await page.locator('#board').getAttribute('data-eye-demo-side'),'opponent');
  await page.click('#eye-lesson-exit');assert.equal(await page.locator('#board').getAttribute('data-stone-count'),'2');
 }
 await page.waitForTimeout(400);const idle=await page.evaluate(()=>idleSnapshot());await page.waitForTimeout(700);
 const after=await page.evaluate(()=>idleSnapshot());for(const k of ['raf','draw','upload'])assert.equal(after[k],idle[k]);
 await page.click('#review-tab');await page.waitForFunction(()=>!document.querySelector('#next').disabled);await page.click('#play-tab');
 // Reload with the network really unavailable: code, Pixi, teaching and Worker must work.
 await context.setOffline(true);await page.reload();await page.waitForSelector('#board[data-stone-count="2"]');
 await page.click("[data-dialog=new-dialog]");await page.check("[name=opponent][value=bot]");
 await page.click('#new');await page.click('#accept-action');
 await page.locator('.intersection').nth(0).click();await page.waitForSelector('#board[data-stone-count="2"]');
 if(await page.isVisible('#coach-close'))await page.click('#coach-close');await page.click('[data-dialog="insight-dialog"]');await page.click('[data-eye-lesson="2"]');await page.click('#lesson-line-start');
 await page.click('#lesson-line-next');await page.click('#lesson-line-next');
 await page.setViewportSize({width:390,height:844});await page.waitForTimeout(350);
 await page.screenshot({path:'artifacts/eyes-replies-mobile.png',fullPage:true});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 await page.click('#eye-lesson-exit');await page.click('#review-tab');await page.waitForFunction(()=>!document.querySelector('#next').disabled);
 await choose(page,"games",'1');
 await page.waitForFunction(()=>document.querySelector('#status').textContent.includes('尚未离线保存'));
 await page.click('#play-tab');
 await context.setOffline(false);
 await page.click('[data-dialog="settings-dialog"]');await page.click("[data-section=general]");
 await page.evaluate(()=>{
  const event=new Event('beforeinstallprompt',{cancelable:true});
  event.prompt=async()=>{window.installPromptCalled=true;};event.userChoice=Promise.resolve({outcome:'dismissed'});window.dispatchEvent(event);
 });
 await page.click('#pwa-install');assert.equal(await page.evaluate(()=>window.installPromptCalled),true);
 assert.equal(await page.locator('#pwa-install').isVisible(),false);
 await page.waitForTimeout(350);await page.screenshot({path:'artifacts/pwa-settings-mobile.png',fullPage:true});
 await page.keyboard.press('Escape');
 const beforeUpdate=await page.evaluate(()=>localStorage.getItem('yiyigo-v1'));
 await page.evaluate(async()=>{
  await caches.open('unrelated-app-cache');
  const engine = await caches.open('yiyigo:'+(await navigator.serviceWorker.ready).scope+':engine-v1');
  await engine.put('ai/retained-test',new Response('saved model'));
  const key=(await caches.keys()).find(k=>k.startsWith('yiyigo:')&&!k.endsWith(':games')&&!k.endsWith(':engine-v1'));
  await (await caches.open(key)).put(new URL('assets/previous-release.js',location.href),new Response('previous version chunk'));
 });
 const oldTab=await context.newPage();await oldTab.goto(url);await oldTab.waitForSelector('#board[data-stone-count="2"]');
 await oldTab.evaluate(()=>window.oldTabMarker='still playing');
 revision=1;await page.click('[data-dialog="settings-dialog"]');await page.click("[data-section=general]");await page.click('#pwa-check');
 await page.waitForSelector('#pwa-update:not([hidden])');
 await page.waitForFunction(()=>!document.querySelector('#pwa-check').disabled);
 assert.match(await page.locator('#pwa-update-status').textContent(),/新版本已准备好/);
 assert.equal(await page.evaluate(()=>localStorage.getItem('yiyigo-v1')),beforeUpdate);
 await page.click('#pwa-update');await page.click('#confirm-action button[value=cancel]');assert.equal(await page.locator('#board').getAttribute('data-stone-count'),'2');
 // Updating from a lesson must save the original free game, and must stop if saving fails.
 await page.keyboard.press('Escape');if(await page.isVisible('#coach-close'))await page.click('#coach-close');await page.click('[data-dialog="insight-dialog"]');await page.click('[data-eye-lesson="2"]');
 await page.click('[data-dialog="settings-dialog"]');await page.click("[data-section=general]");
 await page.evaluate(()=>{window.originalStorageWrite=Storage.prototype.setItem;Storage.prototype.setItem=()=>{throw new DOMException('full','QuotaExceededError');};});
 await page.click('#pwa-update');await page.click('#accept-action');
 await page.waitForFunction(()=>document.querySelector('#pwa-status').textContent.includes('已取消更新'));
 assert.equal(await page.evaluate(async()=>!!(await navigator.serviceWorker.getRegistration()).waiting),true);
 assert.equal(await page.evaluate(()=>localStorage.getItem('yiyigo-v1')),beforeUpdate);
 await page.evaluate(()=>{Storage.prototype.setItem=window.originalStorageWrite;});
 await page.click('#pwa-update');await Promise.all([page.waitForEvent('load'),page.click('#accept-action')]);
 await page.waitForSelector('#board[data-stone-count="2"]');
 assert.equal(await page.evaluate(()=>localStorage.getItem('yiyigo-v1')),beforeUpdate);
 const keys=await page.evaluate(()=>caches.keys());assert.ok(keys.includes('unrelated-app-cache'));assert.ok(keys.some(k=>k.endsWith('-qa1')));
 await context.setOffline(true);
 assert.equal(await oldTab.evaluate(async()=>await (await fetch('assets/previous-release.js')).text()),'previous version chunk');
 assert.equal(await oldTab.evaluate(()=>window.oldTabMarker),'still playing');
 await page.reload();await page.waitForSelector('#board[data-stone-count="2"]');
 await oldTab.close();await context.setOffline(false);
 revision=2;await page.evaluate(async()=>{await (await navigator.serviceWorker.ready).update();});
 if(!await page.locator('#settings-dialog').isVisible())await page.click('[data-dialog="settings-dialog"]');await page.click("[data-section=general]");await page.waitForSelector('#pwa-update:not([hidden])');
 await page.click('#pwa-update');await Promise.all([page.waitForEvent('load'),page.click('#accept-action')]);
 await page.waitForSelector('#board[data-stone-count="2"]');
 const finalKeys=await page.evaluate(()=>caches.keys());
 assert.equal(finalKeys.filter(k=>k.startsWith('yiyigo:')&&!k.endsWith(':games')&&!k.endsWith(':engine-v1')).length,1);
 assert.ok(finalKeys.includes('unrelated-app-cache'));
 assert.equal(await page.evaluate(async()=>(await caches.match('ai/retained-test'))?.text()),'saved model');
 assert.deepEqual(errors,[]);
 // A failed first precache must leave the online application usable, and report failure.
 failIcon=true;const broken=await browser.newContext();const fresh=await broken.newPage();await fresh.goto(url);
 await fresh.waitForSelector('#board[data-stone-count]');await fresh.waitForFunction(()=>document.querySelector('#pwa-status').textContent.includes('未能准备好'));
 await fresh.locator('.intersection').nth(0).click();assert.equal(await fresh.locator('#board').getAttribute('data-stone-count'),'1');
 await broken.close();
});
