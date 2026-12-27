import { choose,startBot } from "./menu.mjs";
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {createServer} from 'vite';
test('repeated games, staged size, cancelled/new game after replay and replay boundaries',{timeout:90000},async t=>{
 const server=await createServer({server:{host:'127.0.0.1',port:0},logLevel:'error'});await server.listen();t.after(()=>server.close());const browser=await chromium.launch({args:['--use-angle=metal']});t.after(()=>browser.close());const page=await browser.newPage({viewport:{width:1280,height:900}}),errors=[];let accept=true,confirms=0;const submit=async()=>{await page.click('#new');if(await page.isVisible('#confirm-action')){confirms++;await page.click(accept?'#accept-action':'#confirm-action [value=cancel]');}if(accept)await page.waitForSelector('#new-dialog',{state:'hidden'});};page.on('pageerror',e=>errors.push(e.message));await page.goto(`http://127.0.0.1:${server.httpServer.address().port}`);await page.waitForSelector('#board[data-stone-count]');
 const newDialog=()=>page.click('[data-dialog=new-dialog]');
 for(const n of [9,13,19]){
  const previous=await page.locator('.intersection').count(),before=confirms;await newDialog();await page.check('[name=size][value="'+n+'"]');assert.equal(confirms,before);assert.equal(await page.locator('.intersection').count(),previous);await submit();assert.equal(await page.locator('.intersection').count(),n*n);
  for(const i of [n+1,2*n+2,n+2,2*n+3,n+3,3*n+3])await page.locator('.intersection').nth(i).click();await page.click('#undo');await page.click('#undo');await page.click('#pass');assert.equal(await page.locator('#board').getAttribute('data-stone-count'),'4');
 }
 await newDialog();accept=false;await submit();assert.ok(await page.locator('#new-dialog').isVisible());assert.equal(await page.locator('#board').getAttribute('data-stone-count'),'4');await page.keyboard.press('Escape');
 await page.click('#review-tab');await page.waitForFunction(()=>document.querySelector('#timeline').max==='175');assert.ok(await page.locator('#prev').isDisabled());await page.locator('#timeline').fill('175');await page.locator('#timeline').dispatchEvent('input');assert.ok(await page.locator('#next').isDisabled());await choose(page,"playback-mode","replay");
  await page.click('#auto');await page.waitForFunction(()=>document.querySelector('#auto').textContent==='暂停回放');await page.click('#auto');
 await page.click('#play-tab');await newDialog();await page.check('[name=size][value="9"]');await submit();assert.ok(await page.locator('#new-dialog').isVisible());assert.equal(await page.locator('#play-tab').getAttribute('aria-pressed'),'true');accept=true;await submit();assert.equal(await page.locator('#play-tab').getAttribute('aria-pressed'),'true');assert.equal(await page.locator('.intersection').count(),81);assert.equal(await page.locator('#board').getAttribute('data-stone-count'),'0');await page.waitForTimeout(1100);assert.equal(await page.locator('#board').getAttribute('data-stone-count'),'0');
 await startBot(page);await page.locator('.intersection').nth(40).click();await page.waitForFunction(()=>document.querySelector('#board').dataset.stoneCount==='2');await page.click('#undo');assert.equal(await page.locator('#board').getAttribute('data-stone-count'),'0');
 await page.setViewportSize({width:390,height:844});await page.screenshot({path:'artifacts/playtest-after-mobile.png',fullPage:true});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));assert.deepEqual(errors,[]);
});
