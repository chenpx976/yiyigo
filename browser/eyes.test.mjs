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

test('five/six-point lessons: reversible demo, actual board, mobile and idle', {timeout:60000},async t=>{
 const server=await createServer({server:{host:'127.0.0.1',port:0},logLevel:'error'});await server.listen();t.after(()=>server.close());
 const browser=await chromium.launch({args:['--use-angle=metal']});t.after(()=>browser.close());
 const page=await browser.newPage({viewport:{width:1280,height:960},reducedMotion:'reduce'}),errors=[];
 page.on('pageerror',e=>errors.push(e.message));await page.addInitScript(idleProbe);
 await page.goto(`http://127.0.0.1:${server.httpServer.address().port}`);await page.waitForSelector('#board[data-stone-count]');
 await page.locator('.intersection').nth(0).click();
 const saved=await page.evaluate(()=>localStorage.getItem('yiyigo-v1'));
 for(const [index,name,eyes,key] of [[0,'花五',4,40],[1,'刀五',2,39],[2,'花六',3,40]]){
  await page.click('[data-dialog="insight-dialog"]');await page.click(`[data-eye-lesson="${index}"]`);
  assert.match(await page.locator('#eye-lesson-title').textContent(),new RegExp(name));
  assert.equal(await page.locator('#board').getAttribute('data-eye-candidates'),'1');
  const stones=await page.locator('#board').getAttribute('data-stone-count');
  await page.click('#eye-demo');assert.equal(await page.locator('#board').getAttribute('data-eye-demo'),String(key));
  assert.match(await page.locator('#eye-demo-caption').textContent(),new RegExp(`${eyes} 个安全眼区`));
  assert.equal(await page.locator('#board').getAttribute('data-stone-count'),stones);
  assert.equal(await page.locator('#board').getAttribute('data-two-eyes'),'false');
  assert.equal(await page.evaluate(()=>localStorage.getItem('yiyigo-v1')),saved);
  await page.screenshot({path:`artifacts/eyes-lesson-${index}.png`,fullPage:true});
  await page.waitForTimeout(400);const idle=await page.evaluate(()=>idleSnapshot());await page.waitForTimeout(600);const after=await page.evaluate(()=>idleSnapshot());
  for(const k of ['raf','draw','upload'])assert.equal(after[k],idle[k],`${name} idle ${k}`);
  await page.click('#eye-demo');assert.equal(await page.locator('#board').getAttribute('data-eye-demo'),'-1');
  await page.click('#eye-lesson-exit');assert.equal(await page.locator('#board').getAttribute('data-stone-count'),'1');
 }
 // Restoring a replay retains its exact cursor and board, not just free play.
 await page.click('#review-tab');await page.waitForFunction(()=>!document.querySelector('#next').disabled);await page.click('#next');
 const replayCount=await page.locator('#review-count').textContent(),replayStones=await page.locator('#board').getAttribute('data-stone-count');
 await page.click('[data-dialog="insight-dialog"]');await page.click('[data-eye-lesson="2"]');await page.click('#eye-demo');await page.click('#eye-lesson-exit');
 assert.equal(await page.locator('#review-count').textContent(),replayCount);assert.equal(await page.locator('#board').getAttribute('data-stone-count'),replayStones);
 await page.click('#play-tab');assert.equal(await page.locator('#board').getAttribute('data-stone-count'),'1');
 const mobile=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,reducedMotion:'reduce'});t.after(()=>mobile.close());
 const phone=await mobile.newPage();phone.on('pageerror',e=>errors.push(e.message));await phone.goto(page.url());await phone.waitForSelector('#board[data-stone-count]');
 await phone.locator('[data-dialog="insight-dialog"]').tap();await phone.locator('[data-eye-lesson="0"]').tap();await phone.locator('#eye-demo').tap();
 assert.equal(await phone.locator('#board').getAttribute('data-eye-demo'),'40');
 await phone.screenshot({path:'artifacts/eyes-lesson-mobile.png',fullPage:true});assert.ok(await phone.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 await phone.locator('#eye-lesson-exit').tap();assert.equal(await phone.locator('#board').getAttribute('data-stone-count'),'0');
 // Owner-colour preview works even when it is the opponent's turn, without changing the game.
 await page.evaluate(()=>localStorage.setItem('yiyigo-v1',JSON.stringify({sgf:'(;SZ[9]PL[B]AW[cc][dc][ec][fc][gc][cd][dd][fd][gd][ce][ge][cf][df][ff][gf][cg][dg][eg][fg][gg])',opponent:'human'})));
 await page.reload();await page.waitForSelector('#board[data-stone-count]');await page.locator('.intersection').nth(20).click();
 assert.equal(await page.locator('#board').getAttribute('data-eye-candidates'),'1');
 const whiteBefore=await page.evaluate(()=>localStorage.getItem('yiyigo-v1'));
 await page.locator('#eye-demo').focus();await page.keyboard.press('Enter');
 assert.match(await page.locator('#eye-demo-caption').textContent(),/假设白先/);
 assert.equal(await page.locator('#turn').textContent(),'黑棋落子');
 assert.equal(await page.evaluate(()=>localStorage.getItem('yiyigo-v1')),whiteBefore);
 await page.locator('.intersection').nth(0).click();assert.equal(await page.locator('#board').getAttribute('data-eye-demo'),'-1');
 assert.deepEqual(errors,[]);
});
