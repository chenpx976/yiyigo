import {test} from 'node:test';
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {createServer} from 'vite';
import {idleProbe} from './idle-probe.mjs';
test('Pixi transitions retire captures, restore rapid undo, and release observers/GPU loop', {timeout:60000},async t=>{
 const server=await createServer({server:{host:'127.0.0.1',port:0},logLevel:'error'});await server.listen();t.after(()=>server.close());const browser=await chromium.launch({args:['--use-angle=metal']});t.after(()=>browser.close());
 const page=await browser.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));await page.addInitScript(idleProbe);await page.goto(`http://127.0.0.1:${server.httpServer.address().port}/browser/pixi-fixture.html`);await page.waitForFunction(()=>window.pixiFixture);
 await page.evaluate(()=>{pixiFixture.load('(;SZ[9]AB[dd][ed]AW[cd][dc][ec][fd][de]PL[W])');pixiFixture.play(40);});
 assert.equal(await page.evaluate(()=>pixiFixture.game.captures[2]),2);
 assert.ok(await page.evaluate(()=>[...pixiFixture.board.surfaces.values()].some(s=>s.to===0)));
 await page.waitForFunction(()=>pixiFixture.board.frame===0&&[...pixiFixture.board.surfaces.values()].every(s=>s.to!==0));
 assert.equal(await page.locator('.intersection').nth(30).getAttribute('aria-label'),'D6 空点');
 await page.evaluate(()=>pixiFixture.load('(;SZ[9]AB[dd][fd]AW[de])'));
 const before=await page.evaluate(()=>pixiFixture.game.board.slice());
 await page.evaluate(()=>{pixiFixture.play(40);pixiFixture.undo();pixiFixture.play(41);pixiFixture.undo();});
 await page.waitForFunction(()=>pixiFixture.board.frame===0);assert.deepEqual(await page.evaluate(()=>pixiFixture.game.board),before);
 const shot=await page.locator('#board canvas').screenshot();await page.evaluate(()=>{pixiFixture.board.connections.clear();pixiFixture.board.surfaces.clear();pixiFixture.board.key='';pixiFixture.reset();});
 assert.deepEqual(await page.locator('#board canvas').screenshot(),shot,'settled rapid undo should match clean rebuild');
 await page.evaluate(()=>pixiFixture.destroy());assert.equal(await page.locator('#board canvas').count(),0);assert.equal(await page.locator('.intersection').count(),0);
 await page.waitForTimeout(300);const counts=await page.evaluate(()=>idleSnapshot());await page.setViewportSize({width:900,height:700});await page.waitForTimeout(600);const after=await page.evaluate(()=>idleSnapshot());for(const key of ['raf','draw','upload'])assert.equal(after[key],counts[key]);assert.equal(after.pending,0);assert.deepEqual(errors,[]);
});

test('settled redraws reuse the grid and crown texture; view, size and stones still invalidate them', {timeout:60000},async t=>{
 const server=await createServer({server:{host:'127.0.0.1',port:0},logLevel:'error'});await server.listen();t.after(()=>server.close());
 const browser=await chromium.launch({args:['--use-angle=metal']});t.after(()=>browser.close());
 const page=await browser.newPage({reducedMotion:'reduce'});await page.goto(`http://127.0.0.1:${server.httpServer.address().port}/browser/pixi-fixture.html`);await page.waitForFunction(()=>window.pixiFixture);
 const result=await page.evaluate(()=>{
  const f=window.pixiFixture;f.load('(;SZ[9]AB[dd])');
  const r=f.board.renderer,counts={grid:0,texture:0};
  const clear=r.grid.clear.bind(r.grid),update=r.stoneSource.update.bind(r.stoneSource);
  r.grid.clear=(...args)=>{counts.grid++;return clear(...args);};
  r.stoneSource.update=(...args)=>{counts.texture++;return update(...args);};
  for(let i=0;i<4;i++)f.board.render(f.game,i%2?30:-1,false);
  const settled={...counts};
  f.play(40);const moved={...counts};
  r.setView(9,[4.5,4],10);r.setView(9,[4.5,4],10);const panned={...counts};
  r.setSize(641);r.setSize(641);const resized={...counts};
  f.load('(;SZ[13]AB[gg])');const boardSize={...counts};
  f.destroy();return {settled,moved,panned,resized,boardSize};
 });
 assert.deepEqual(result.settled,{grid:0,texture:0});
 assert.equal(result.moved.grid,0);assert.equal(result.moved.texture,1);
 assert.equal(result.panned.grid,1);assert.equal(result.panned.texture,1);
 assert.equal(result.resized.grid,2);assert.equal(result.resized.texture,1);
 assert.equal(result.boardSize.grid,3);assert.equal(result.boardSize.texture,2);
});
