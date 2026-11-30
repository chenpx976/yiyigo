import {test} from 'node:test';
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {createServer} from 'vite';
test('board-first layout, dialogs, focus mode and mobile controls', {timeout:90000}, async t=>{
 const server=await createServer({server:{host:'127.0.0.1',port:0},logLevel:'error'});await server.listen();t.after(()=>server.close());
 const browser=await chromium.launch({args:['--use-angle=metal']});t.after(()=>browser.close());
 const page=await browser.newPage({viewport:{width:1440,height:900},reducedMotion:'reduce'}),errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto(`http://127.0.0.1:${server.httpServer.address().port}`);await page.waitForSelector('#board[data-renderer]');
 await page.locator('.intersection').nth(40).click();await page.waitForFunction(()=>document.querySelector('#board').dataset.stoneCount==='1');
 await page.click('#undo');await page.waitForFunction(()=>document.querySelector('#board').dataset.stoneCount==='0');
 const fits=()=>page.evaluate(()=>{const b=document.querySelector('.control-dock').getBoundingClientRect();return b.bottom<=innerHeight&&document.documentElement.scrollWidth<=innerWidth;});assert.ok(await fits());
 await page.screenshot({path:'artifacts/layout-desktop.png',fullPage:true});
 await page.getByRole('button',{name:'棋局设置',exact:true}).click();await page.selectOption('#size','13');await page.click('#new');assert.equal(await page.locator('dialog[open]').count(),0);await page.waitForFunction(()=>document.querySelectorAll('.intersection').length===169);
 await page.click('[data-dialog="insight-dialog"]');assert.ok(await page.locator('#insight-dialog').isVisible());await page.keyboard.press('Escape');assert.ok(await page.locator('[data-dialog="insight-dialog"]').evaluate(e=>e===document.activeElement));
 await page.click('#focus-toggle');assert.equal(await page.locator('#focus-toggle').getAttribute('aria-pressed'),'true');await page.click('#focus-toggle');
 await page.click('#review-tab');await page.waitForFunction(()=>document.querySelector('#timeline').max==='175');await page.selectOption('#games','9');await page.waitForFunction(()=>document.querySelector('#timeline').max==='128');await page.locator('#timeline').fill('80');await page.locator('#timeline').dispatchEvent('input');
 await page.screenshot({path:'artifacts/layout-review.png',fullPage:true});
 await page.click('[data-dialog="record-dialog"]');assert.ok(await page.locator('#source').isVisible());await page.screenshot({path:'artifacts/layout-record-dialog.png'});await page.keyboard.press('Escape');
 for(const [width,height] of [[390,844],[360,740],[768,1024]]){await page.setViewportSize({width,height});assert.ok(await fits(),`${width} review controls fit`);await page.screenshot({path:`artifacts/layout-${width}-review.png`,fullPage:true});await page.click('#play-tab');assert.ok(await fits(),`${width} play controls fit`);await page.screenshot({path:`artifacts/layout-${width}-play.png`,fullPage:true});await page.click('#review-tab');}
 await page.setViewportSize({width:1280,height:1000});
 for(const [name,path,ready] of [['atlas','/dev/case-atlas.html','#status'],['roots','/dev/connection-lab.html?case=hub','#status'],['side','/dev/connection-lab.html?case=jump&angle=side','#status'],['rapid','/dev/transition-review.html?mode=rapid&phase=100','#verification']]){
  await page.goto(`http://127.0.0.1:${server.httpServer.address().port}`+path);await page.waitForFunction(s=>document.querySelector(s)?.textContent.length>0,ready);await page.screenshot({path:`artifacts/layout-check-${name}.png`,fullPage:true});
 }
 assert.deepEqual(errors,[]);
});
