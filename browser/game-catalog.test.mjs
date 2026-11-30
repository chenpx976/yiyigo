import {test} from 'node:test';
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {createServer} from 'vite';

test('replay catalog switches 9/13/19 boards in main and Pixi', {timeout:120000}, async t => {
 const server=await createServer({server:{host:'127.0.0.1',port:0},logLevel:'error'});await server.listen();t.after(()=>server.close());
 const browser=await chromium.launch({headless:true,args:['--use-angle=metal']});t.after(()=>browser.close());
 const page=await browser.newPage({viewport:{width:1280,height:1000}}), errors=[];page.on('pageerror',e=>errors.push(e.message));
 const origin=`http://127.0.0.1:${server.httpServer.address().port}`;
 await page.goto(origin);await page.waitForSelector('#board[data-renderer]');await page.click('#review-tab');
 await page.waitForFunction(()=>document.querySelector('#timeline').max==='175');
 assert.equal(await page.locator('#games option').count(),16);
 for(const [id,n,count] of [['3',9,43],['9',13,128],['14',19,180]]) {
  await page.selectOption('#games',id);await page.waitForFunction(count=>document.querySelector('#timeline').max===String(count),count);
  assert.match(await page.locator('#game-meta').textContent(),new RegExp(`${n} 路`));
  assert.equal(await page.locator('#record-license').isVisible(),false);
  await page.locator('#timeline').fill(String(count));await page.locator('#timeline').dispatchEvent('input');
  assert.equal(await page.locator('#timeline').inputValue(),String(count));
  await page.screenshot({path:`artifacts/catalog-main-${n}.png`,fullPage:true});
  await page.locator('#timeline').fill('0');await page.locator('#timeline').dispatchEvent('input');
 }
 await page.selectOption('#games','0');await page.waitForFunction(()=>document.querySelector('#timeline').max==='175');await page.click('[data-dialog="record-dialog"]');assert.equal(await page.locator('#record-license').isVisible(),true);await page.keyboard.press('Escape');
 await page.goto(origin+'/dev/pixi.html');await page.waitForSelector('#board[data-renderer="pixi-webgl"]');assert.equal(new URL(page.url()).pathname,'/');
 await page.setViewportSize({width:390,height:844});await page.screenshot({path:'artifacts/catalog-pixi-mobile.png',fullPage:true});
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'mobile must not overflow');
 assert.deepEqual(errors,[]);
});
