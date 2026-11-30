import {test} from 'node:test';
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {createServer} from 'vite';
import {idleProbe} from './idle-probe.mjs';
const setup='(;SZ[9]PL[B]AB[cc][dc][ec][fc][gc][cd][gd][ce][de][ee][fe][ge])';
test('eye regions, split preview, settings, unchanged replay and idle', {timeout:60000},async t=>{
 const server=await createServer({server:{host:'127.0.0.1',port:0},logLevel:'error'});await server.listen();t.after(()=>server.close());const browser=await chromium.launch({args:['--use-angle=metal']});t.after(()=>browser.close());const page=await browser.newPage({viewport:{width:1280,height:960},reducedMotion:'reduce'}),errors=[];page.on('pageerror',e=>errors.push(e.message));await page.addInitScript(idleProbe);await page.addInitScript(sgf=>localStorage.setItem('yiyigo-v1',JSON.stringify({sgf,opponent:'human'})),setup);
 await page.goto(`http://127.0.0.1:${server.httpServer.address().port}`);await page.waitForSelector('#board[data-stone-count]');
 await page.locator('.intersection').nth(20).click();assert.equal(await page.locator('#board').getAttribute('data-eye-candidates'),'1');await page.screenshot({path:'artifacts/eyes-straight-three.png',fullPage:true});
 const before=await page.locator('#board').getAttribute('data-stone-count');await page.locator('.intersection').nth(31).hover();assert.equal(await page.locator('#board').getAttribute('data-stone-count'),before);assert.equal(await page.locator('#board').getAttribute('data-two-eyes'),'false');await page.screenshot({path:'artifacts/eyes-split-preview.png',fullPage:true});
 await page.click('[data-dialog="insight-dialog"]');assert.match(await page.locator('#eye-description').textContent(),/分眼候选/);await page.keyboard.press('Escape');
 await page.locator('.intersection').nth(31).click();await page.locator('.intersection').nth(20).click();assert.equal(await page.locator('#board').getAttribute('data-two-eyes'),'true');await page.screenshot({path:'artifacts/eyes-confirmed.png',fullPage:true});
 await page.click('#undo');await page.locator('.intersection').nth(20).click();assert.equal(await page.locator('#board').getAttribute('data-two-eyes'),'false');
 await page.getByRole('button',{name:'棋局设置',exact:true}).click();await page.uncheck('#eye-hints');await page.keyboard.press('Escape');assert.equal(await page.locator('#board').getAttribute('data-eye-regions'),'0');
 await page.getByRole('button',{name:'棋局设置',exact:true}).click();await page.check('#eye-hints');await page.keyboard.press('Escape');await page.locator('.intersection').nth(20).click();
 await page.waitForTimeout(400);const idle=await page.evaluate(()=>idleSnapshot());await page.waitForTimeout(800);const after=await page.evaluate(()=>idleSnapshot());for(const k of ['raf','draw','upload'])assert.equal(after[k],idle[k]);
 await page.setViewportSize({width:390,height:844});await page.screenshot({path:'artifacts/eyes-mobile.png',fullPage:true});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));assert.deepEqual(errors,[]);
});
