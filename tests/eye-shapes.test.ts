import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Go,type Color} from '../src/engine';
import {analyzeEyes,eyeShape} from '../src/eye-shapes';
const shapeCases:[string,number[][],boolean][]=[['直二',[[0,0],[1,0]],false],['直三',[[0,0],[1,0],[2,0]],true],['曲三',[[0,0],[1,0],[1,1]],true],['直四',[[0,0],[1,0],[2,0],[3,0]],true],['曲四',[[0,0],[1,0],[2,0],[2,1]],true],['丁四',[[0,0],[1,0],[2,0],[1,1]],true],['方四',[[0,0],[1,0],[0,1],[1,1]],false]];
function position(points:number[][],color:Color,n=9){
 const game=new Go(n),minX=Math.min(...points.map(p=>p[0])),maxX=Math.max(...points.map(p=>p[0])),minY=Math.min(...points.map(p=>p[1])),maxY=Math.max(...points.map(p=>p[1]));
 for(let y=Math.max(0,minY-1);y<=Math.min(n-1,maxY+1);y++)for(let x=Math.max(0,minX-1);x<=Math.min(n-1,maxX+1);x++)if(!points.some(p=>p[0]===x&&p[1]===y))game.board[y*n+x]=color;
 return game;
}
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
