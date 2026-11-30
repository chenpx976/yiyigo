import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Go,type Color} from '../src/engine';
import {analyzeEyes,eyeShape,previewEyeAttack} from '../src/eye-shapes';
import {eyeLessons,eyeLessonPosition} from '../src/eye-lessons';
const shapeCases:[string,number[][],boolean][]=[['直二',[[0,0],[1,0]],false],['直三',[[0,0],[1,0],[2,0]],true],['曲三',[[0,0],[1,0],[1,1]],true],['直四',[[0,0],[1,0],[2,0],[3,0]],true],['曲四',[[0,0],[1,0],[2,0],[2,1]],true],['丁四',[[0,0],[1,0],[2,0],[1,1]],true],['方四',[[0,0],[1,0],[0,1],[1,1]],false]];
function position(points:number[][],color:Color,n=9){
 const game=new Go(n),minX=Math.min(...points.map(p=>p[0])),maxX=Math.max(...points.map(p=>p[0])),minY=Math.min(...points.map(p=>p[1])),maxY=Math.max(...points.map(p=>p[1]));
 for(let y=Math.max(0,minY-1);y<=Math.min(n-1,maxY+1);y++)for(let x=Math.max(0,minX-1);x<=Math.min(n-1,maxX+1);x++)if(!points.some(p=>p[0]===x&&p[1]===y))game.board[y*n+x]=color;
 return game;
}
for(const lesson of eyeLessons)shapeCases.push([lesson.name,lesson.points.map(p=>[...p]),true]);
for(const [name,points,canSplit] of shapeCases)test(`${name}: both colors, all symmetries and board sizes`,()=>{
 for(const n of [9,13,19])for(const color of [1,2] as const)for(const swap of [false,true])for(const sx of [-1,1])for(const sy of [-1,1]){
  const q=points.map(([x,y])=>swap?[y*sx+4,x*sy+4]:[x*sx+4,y*sy+4]);const game=position(q,color,n),selected=q[0][1]*n+q[0][0],before=JSON.stringify(game);
  assert.equal(eyeShape(q.map(([x,y])=>y*n+x),n),name);
  const result=analyzeEyes(game,selected)!;assert.ok(result.shapes.includes(name));assert.equal(result.candidates.length>0,canSplit);assert.equal(result.alive,false);assert.equal(JSON.stringify(game),before,'analysis must not change the game');
 }
});
test('two separate vital regions certify only their one actual connected chain',()=>{
 const game=position([[3,3],[5,3]],1);const result=analyzeEyes(game,3*9+3)!;assert.equal(result.alive,true);assert.equal(result.secure.length,2);
 game.board[2*9+4]=0;game.board[3*9+4]=0;game.board[4*9+4]=0;
 assert.equal(analyzeEyes(game,2*9+3)?.alive,false);
});
test('open wall, enemy intrusion, single-eye and unrecognized positions are not called dead/alive',()=>{
 const game=position([[3,3],[4,3],[5,3]],1);game.board[2*9+4]=0;
 assert.equal(analyzeEyes(game,2*9+3)?.candidates.length,0);
 const invaded=position([[3,3],[4,3],[5,3]],1);invaded.board[3*9+4]=2;
 assert.equal(analyzeEyes(invaded,2*9+3)?.alive,false);
 assert.equal(analyzeEyes(new Go(9),40),null);
});
test('edge and corner use real board boundaries; owner-turn candidates do not play moves',()=>{
 for(const points of [[[0,0],[1,0],[2,0]],[[0,3],[0,4],[0,5]]]){
  const game=position(points,2),result=analyzeEyes(game,points[0][1]*9+points[0][0])!;
  assert.equal(result.candidates.length,1);assert.equal(result.color,2);assert.equal(game.turn,1);
 }
});

test('new shapes: exact vital move, safe supporting chains and lesson purity',()=>{
 for(let index=0;index<eyeLessons.length;index++){
  const {game,selected,key}=eyeLessonPosition(index),before=JSON.stringify(game);
  const result=analyzeEyes(game,selected)!;
  assert.deepEqual(result.candidates.map(c=>c.point),[key]);
  assert.equal(result.candidates[0].eyes.length,[4,2,3][index]);
  assert.equal(JSON.stringify(game),before);
  assert.equal(game.play(key,1),null);
  assert.equal(analyzeEyes(game,selected)?.alive,true);
  assert.equal(analyzeEyes(game,key)?.alive,true);
  game.undo();assert.equal(analyzeEyes(game,selected)?.alive,false);
 }
});
test('new shapes: rotations preserve the exact key, edges/corners and enemy-first are conservative',()=>{
 for(const lesson of eyeLessons)for(const n of [9,13,19])for(const color of [1,2] as const)for(const swap of [false,true])for(const sx of [-1,1])for(const sy of [-1,1]){
  const transform=([x,y]:readonly number[])=>swap?[y*sx,x*sy]:[x*sx,y*sy];
  const raw=lesson.points.map(transform),minX=Math.min(...raw.map(p=>p[0])),minY=Math.min(...raw.map(p=>p[1]));
  for(const [ox,oy] of [[0,0],[0,3],[3,3]]){
   const shift=([x,y]:number[])=>[x-minX+ox,y-minY+oy],q=raw.map(shift),k=shift(transform(lesson.key)),key=k[1]*n+k[0];
   const game=position(q,color,n),selected=q[0][1]*n+q[0][0];
   const result=analyzeEyes(game,selected);
   if(!result){assert.ok(ox===0||oy===0);continue;}
   if(result.regions.some(r=>r.chains.length>1)){assert.equal(result.alive,false);assert.equal(result.candidates.length,0);continue;}
   if(ox===0||oy===0)assert.ok(result.candidates.every(c=>c.point===key));
   else assert.deepEqual(result.candidates.map(c=>c.point),[key],`${lesson.name} key`);
   game.board[key]=color===1?2:1;
   assert.equal(analyzeEyes(game,result.anchor)?.alive,false);
   assert.equal(analyzeEyes(game,result.anchor)?.candidates.length,0);
  }
 }
});
test('unsafe shared eye support is removed rather than treated as virtual connection',()=>{
 const {game,selected,key}=eyeLessonPosition(0);game.play(key,1);
 // Leave the centre with only one eye; the outer block must not borrow unsafe support.
 for(const p of game.neighbors(key).slice(0,3))game.board[p]=2;
 assert.equal(analyzeEyes(game,selected)?.alive,false);
});
test('larger shapes with a breached wall or ended game do not suggest a move',()=>{
 for(let index=0;index<eyeLessons.length;index++){
  const {game,selected}=eyeLessonPosition(index);
  game.ended=true;assert.equal(analyzeEyes(game,selected)?.candidates.length,0);
  game.ended=false;
  // Open the entire north wall so the supposed eye joins the board exterior.
  for(let x=2;x<=6;x++)game.board[2*9+x]=0;
  assert.equal(analyzeEyes(game,3*9+2)?.candidates.length,0);
  assert.equal(analyzeEyes(game,3*9+2)?.alive,false);
 }
});

test('opponent-first comparison: all three shapes, colors, symmetries and sizes',()=>{
 for(const lesson of eyeLessons)for(const n of [9,13,19])for(const color of [1,2] as const)for(const swap of [false,true])for(const sx of [-1,1])for(const sy of [-1,1]){
  const transform=([x,y]:readonly number[])=>swap?[y*sx+4,x*sy+4]:[x*sx+4,y*sy+4];
  const q=lesson.points.map(transform),game=position(q,color,n),keyXY=transform(lesson.key),key=keyXY[1]*n+keyXY[0];
  const eyes=analyzeEyes(game,q[0][1]*n+q[0][0])!,before=JSON.stringify(game),analysisBefore=JSON.stringify(eyes);
  const attack=previewEyeAttack(game,eyes,key);
  assert.equal(attack.error,null);assert.equal(attack.color,3-color);
  assert.equal(attack.secure.length,0);assert.equal(attack.contested.length,lesson.points.length-1);
  assert.ok(!attack.contested.includes(key));assert.deepEqual(attack.captured,[]);
  assert.ok(eyes.candidates[0].eyes.length>=2);
  assert.equal(JSON.stringify(game),before);assert.equal(JSON.stringify(eyes),analysisBefore);
 }
});
test('opponent preview rejects occupied, ended, non-candidate and repeated positions',()=>{
 const {game,selected,key}=eyeLessonPosition(0),eyes=analyzeEyes(game,selected)!;
 assert.ok(previewEyeAttack(game,eyes,0).error);
 game.ended=true;assert.match(previewEyeAttack(game,eyes,key).error!,/结束/);game.ended=false;
 game.board[key]=2;assert.ok(previewEyeAttack(game,eyes,key).error);game.board[key]=0;
 const repeated=game.board.slice();repeated[key]=2;
 game.history.push({board:repeated,turn:1,captures:[0,0,0],passes:0,ended:false,move:null,color:2});
 const before=JSON.stringify(game);
 assert.match(previewEyeAttack(game,eyes,key).error!,/打劫/);assert.equal(JSON.stringify(game),before);
});
