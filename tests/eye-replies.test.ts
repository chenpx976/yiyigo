import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Go} from '../src/engine';
import {analyzeEyes} from '../src/eye-shapes';
import {eyeReplyPosition,eyeReplyLines,eyeLessonPosition} from '../src/eye-lessons';
for(let index=0;index<3;index++)test(`eye reply line ${index}: legal steps, capture, re-entry, reversible seeking`,()=>{
 const original=eyeLessonPosition(index),before=JSON.stringify(original.game);
 for(let step=0;step<=7;step++){
  const frame=eyeReplyPosition(index,step);
  assert.equal(frame.game.history.length,step);assert.equal(frame.total,7);
  assert.equal(analyzeEyes(frame.game,frame.selected)?.alive,false);
  if(step===6){assert.equal(frame.game.captures[1],index===2?3:2);assert.equal(frame.game.board[frame.key],0);}
  if(step===7)assert.equal(frame.game.board[frame.key],2);
  assert.equal(JSON.stringify(eyeReplyPosition(index,step)),JSON.stringify(frame));
 }
 assert.equal(JSON.stringify(original.game),before);
 assert.deepEqual(eyeReplyPosition(index,0).game.board,original.game.board);
 assert.throws(()=>eyeReplyPosition(index,8));
});
test('authored replies remain legal with both colours, symmetries and board sizes',()=>{
 for(let index=0;index<3;index++)for(const n of [9,13,19])for(const owner of [1,2] as const)for(const swap of [false,true])for(const sx of [-1,1])for(const sy of [-1,1]){
  const transform=(x:number,y:number)=>{x-=4;y-=4;return swap?[4+y*sx,4+x*sy]:[4+x*sx,4+y*sy];};
  const game=new Go(n),base=eyeLessonPosition(index).game;
  base.board.forEach((stone,p)=>{if(stone){const [x,y]=transform(p%9,Math.floor(p/9));game.board[y*n+x]=owner;}});
  eyeReplyLines[index].forEach((point,step)=>{
   const p=point?transform(point[0]+3,point[1]+3):null;
   assert.equal(game.play(p?p[1]*n+p[0]:null,step%2?owner:owner===1?2:1),null);
  });
  assert.equal(game.captures[owner],index===2?3:2);
 }
});
