import { choose } from "./menu.mjs";
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {chromium} from 'playwright';
import {createServer} from 'vite';
import {idleProbe} from './idle-probe.mjs';

test('Pixi homepage: tactical fixtures, real pixels, corpus, touch, FPS and idle', {timeout:180000}, async t=>{
 const server=await createServer({server:{host:'127.0.0.1',port:0},logLevel:'error'});await server.listen();t.after(()=>server.close());
 const browser=await chromium.launch({args:['--use-angle=metal']});t.after(()=>browser.close());
 const page=await browser.newPage({viewport:{width:1280,height:960}}),errors=[],requests=[];
 page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error'||/GL_INVALID|shader.*error/i.test(m.text()))errors.push(m.text());});page.on('request',r=>requests.push(r.url()));await page.addInitScript(idleProbe);
 const origin=`http://127.0.0.1:${server.httpServer.address().port}`;
 const ready=()=>page.waitForSelector('#board[data-renderer="pixi-webgl"][data-stone-count]');
 await page.goto(origin);await ready();assert.equal(await page.locator('#board canvas').count(),1);
 const fixtures=JSON.parse(await readFile('public/tactics/manifest.json','utf8')),report={tactics:[],corpus:[],errors};
 for(const f of fixtures){
  const sgf=(await readFile('public/tactics/'+f.file,'utf8')).replace(/;B\[ed\]\)/,')');
  await page.evaluate(sgf=>localStorage.setItem('yiyigo-v1',JSON.stringify({sgf,opponent:'human'})),sgf);await page.reload();await ready();
  assert.equal(Number(await page.locator('#board').getAttribute('data-atari')),f.atari);
  const before=await page.locator('.intersection').evaluateAll(nodes=>nodes.map(n=>n.getAttribute('aria-label')));
  await page.locator('.intersection').nth(f.point).hover();assert.equal(await page.locator('#board').getAttribute('data-double-atari'),String(f.double));
  await page.screenshot({path:`artifacts/home-pixi-${f.id}.png`,fullPage:true});
  await page.locator('.intersection').nth(f.point).click();await page.waitForFunction(()=>document.querySelector('#move').textContent.startsWith('第 2 手'));
  if(f.double)assert.equal(await page.locator('#board').getAttribute('data-atari'),'2');
  if(['atari','shared-liberty'].includes(f.id))assert.equal(await page.locator('#board').getAttribute('data-atari'),'0');
  await page.click('#undo');assert.deepEqual(await page.locator('.intersection').evaluateAll(nodes=>nodes.map(n=>n.getAttribute('aria-label'))),before);report.tactics.push(f.id);
 }
 await page.emulateMedia({reducedMotion:'reduce'});await page.click('#review-tab');await page.waitForFunction(()=>document.querySelector('#timeline').max==='175');
 for(const f of JSON.parse(await readFile('public/qi-mai/manifest.json','utf8'))){
  await page.locator('#import').setInputFiles({name:f.id+'.sgf',mimeType:'application/x-go-sgf',buffer:await readFile('public/qi-mai/'+f.file)});
  await page.waitForFunction(name=>document.querySelector('#game-meta').textContent===name,f.id+'.sgf');
  const pixels=await page.evaluate(()=>{
   const canvas=document.querySelector('#board canvas'),copy=document.createElement('canvas');copy.width=copy.height=canvas.width;const ctx=copy.getContext('2d');ctx.drawImage(canvas,0,0);const buttons=[...document.querySelectorAll('.intersection')],n=Math.sqrt(buttons.length);let stones=0;
   for(let i=0;i<buttons.length;i++){const text=buttons[i].getAttribute('aria-label');if(text.endsWith('空点'))continue;const x=Math.round((i%n+1)/(n+1)*canvas.width),y=Math.round((Math.floor(i/n)+1)/(n+1)*canvas.height);const p=ctx.getImageData(x+2,y+2,1,1).data;if(text.endsWith('黑棋')?p[0]>130:p[0]<150)return {error:i,p:Array.from(p)};stones++;}return {stones};
  });assert.ok(!('error'in pixels),`${f.id}: ${JSON.stringify(pixels)}`);report.corpus.push({id:f.id,...pixels});
 }
 await choose(page,"games",'14');await page.waitForFunction(()=>document.querySelector('#timeline').max==='180');await page.locator('#timeline').fill('150');await page.locator('#timeline').dispatchEvent('input');
 await page.screenshot({path:'artifacts/home-pixi-19.png',fullPage:true});
 await page.getByRole('button',{name:'设置',exact:true}).click();await page.click('[data-section=general]');await page.click('#general-settings summary');await page.check('#fps-toggle');await page.keyboard.press('Escape');assert.equal(await page.locator('#fps-panels canvas').count(),2);
 await page.emulateMedia({reducedMotion:'no-preference'});await page.click('#next');await page.waitForFunction(()=>/^[1-9][0-9.]* FPS/.test(document.querySelector('#fps-reading').textContent));
 await page.mouse.move(0,0);await new Promise(r=>setTimeout(r,1500));const before=await page.evaluate(()=>idleSnapshot());await new Promise(r=>setTimeout(r,1500));const after=await page.evaluate(()=>idleSnapshot());
 for(const k of ['raf','draw','upload','timer','pending'])assert.equal(after[k],before[k],`idle ${k}`);assert.equal(after.pending,0);report.idle={before,after};
 assert.match(await page.locator('#fps-reading').textContent(),/0 FPS.*已停绘/);
 await page.evaluate(()=>document.querySelector('.arena').style.marginTop='200vh');await new Promise(r=>setTimeout(r,300));const offBefore=await page.evaluate(()=>idleSnapshot());await new Promise(r=>setTimeout(r,600));assert.equal((await page.evaluate(()=>idleSnapshot())).draw,offBefore.draw);await page.evaluate(()=>document.querySelector('.arena').style.marginTop='0');
 await page.setViewportSize({width:390,height:844});await page.screenshot({path:'artifacts/home-pixi-mobile.png',fullPage:true});assert.ok(await page.locator('#board canvas').evaluate(c=>c.width*c.height<=1500000));
 const touch=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true});const phone=await touch.newPage();await phone.goto(origin);await phone.waitForSelector('#board[data-stone-count]');await phone.locator('.intersection').nth(40).tap();await phone.waitForFunction(()=>document.querySelector('#board').dataset.stoneCount==='1');await phone.locator('#undo').tap();await phone.waitForFunction(()=>document.querySelector('#board').dataset.stoneCount==='0');await touch.close();
 await page.click('#play-tab');await page.locator('.intersection').nth(0).focus();await page.keyboard.press('ArrowLeft');assert.equal(await page.locator('.intersection').nth(0).evaluate(e=>e===document.activeElement),true);await page.keyboard.press('ArrowRight');assert.equal(await page.locator('.intersection').nth(1).evaluate(e=>e===document.activeElement),true);
 assert.ok(!requests.some(url=>/\/node_modules\/.*three|\/src\/board\.ts/.test(url)),'homepage must not load Three');assert.deepEqual(errors,[]);await writeFile('artifacts/home-pixi-validation.json',JSON.stringify(report,null,2));
});
