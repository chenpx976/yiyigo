import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Go, gameFromKifu, parseSGF } from '../src/engine';
import { atariGroups, cutCandidates, previewMove } from '../src/tactical-hints';
const load=(id:string)=>gameFromKifu(parseSGF(readFileSync(`public/tactics/${id}.sgf`,'utf8')));
test('authored tactical cases have independent expected atari and double-atari outcomes',()=>{
  for(const f of JSON.parse(readFileSync('public/tactics/manifest.json','utf8'))){const g=load(f.id),before=JSON.stringify(g);assert.equal(atariGroups(g).length,f.atari,f.id);assert.equal(previewMove(g,f.point).doubleAtari,f.double,f.id);assert.equal(JSON.stringify(g),before,'analysis must not mutate board/history');}
});
test('shared last liberty is one marker with two independent groups, capture clears both and undo restores',()=>{
  const g=load('shared-liberty');assert.deepEqual(atariGroups(g).map(g=>[...g.liberties]),[[31],[31]]);
  assert.ok(!cutCandidates(g).some(c=>c.point===31),'captured endpoints are not a cut candidate');
  assert.deepEqual(previewMove(g,31).captured.sort((a,b)=>a-b),[30,32]);g.play(31);assert.equal(atariGroups(g).length,0);g.undo();assert.equal(atariGroups(g).length,2);
});
test('double atari requires distinct newly threatened groups and reports their actual final liberties',()=>{
  const g=load('double-atari'),h=previewMove(g,31);assert.equal(h.atari.length,2);assert.deepEqual(h.atari.flatMap(g=>[...g.liberties]).sort((a,b)=>a-b),[21,41]);
});
test('same chain touching two sides is not double atari; unrelated old atari is excluded',()=>{
  const g=new Go(9);for(const p of [30,39,40])g.board[p]=2;for(const p of [29,38,48,49,41])g.board[p]=1;
  const h=previewMove(g,31);assert.equal(h.doubleAtari,false);assert.equal(h.atari.length,1);
  const separate=load('atari');assert.equal(previewMove(separate,80).atari.length,0);
});
test('cut candidates use legal empty intersections between separate groups, never solid or already connected stones',()=>{
  const g=load('cut');assert.ok(cutCandidates(g).some(c=>c.point===31));assert.equal(previewMove(g,31).cuts.length,1);
  for(const p of [39,40,41])g.board[p]=2;assert.equal(cutCandidates(g).length,0);
});
test('occupied, out-of-board, suicide, ko and ended game cannot show tactical move claims',()=>{
  const g=load('atari');for(const p of [30,-1,100,NaN])assert.ok(previewMove(g,p).error);
  const suicide=new Go(9);for(const p of [1,9])suicide.board[p]=2;assert.ok(previewMove(suicide,0).error);
  const k=gameFromKifu(parseSGF(readFileSync('public/qi-mai/ko.sgf','utf8')));assert.equal(k.play(21),null);assert.ok(previewMove(k,20).error);
  g.ended=true;assert.equal(cutCandidates(g).length,0);assert.ok(previewMove(g,31).error);
});
test('color swap and rotation preserve double atari and single-liberty semantics',()=>{
  for(const id of ['atari','double-atari','shared-liberty'])for(const swap of [false,true])for(let turns=0;turns<4;turns++){
    const source=load(id),g=new Go(9);const rotate=(p:number)=>{let x=p%9,y=Math.floor(p/9);for(let t=0;t<turns;t++)[x,y]=[8-y,x];return y*9+x;};
    source.board.forEach((c,p)=>{g.board[rotate(p)]=c?(swap?3-c:c) as 1|2:0;});g.turn=swap?2:1;
    assert.equal(atariGroups(g).length,atariGroups(source).length);assert.equal(previewMove(g,rotate(31)).doubleAtari,id==='double-atari');
  }
});
test('corner liberties use the real boundary; an enclosed empty region alone is not atari',()=>{
 const corner=new Go(9);corner.board[0]=2;corner.board[1]=1;assert.deepEqual([...atariGroups(corner)[0].liberties],[9]);
 const ring=new Go(9);for(const p of [20,21,22,29,31,38,39,40])ring.board[p]=1;
 assert.equal(ring.board[30],0);assert.equal(atariGroups(ring).length,0);
});
