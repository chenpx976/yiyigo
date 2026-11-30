import { Graphics } from 'pixi.js';
import type { Go } from '../engine';
import type { Group } from '../position';
import type { CutHint, MoveHint } from '../tactical-hints';

export interface HintDisplay { game: Go; atari: Group[]; cuts: CutHint[]; preview: MoveHint | null; selected: number; showAll: boolean; doubles: number[] }
// Rebuilt on a changed position/selection, never from the animation ticker.
export function paintHints(g: Graphics, state: HintDisplay, view: number[], size: number) {
  g.clear();
  const {game,atari,cuts,preview,selected,showAll,doubles} = state;
  const scale=size/view[2], xy=(p:number):[number,number]=>[(p%game.n-view[0])*scale,(Math.floor(p/game.n)-view[1])*scale];
  const amber=0xc07919, teal=0x126865, pink=0x95395a, width=Math.max(1.4,size/500);
  const ring=(p:number,r:number,color:number)=>g.circle(...xy(p),r*scale).stroke({color,width});
  const outline=(group:Group,color:number)=>{
    // Leave connected sides open: no rings through the interior of a real group.
    for(const p of group.stones) for(let part=0;part<64;part++) {
      const a=(part+.5)*Math.PI/32, dx=Math.cos(a),dy=Math.sin(a);
      const neighbor=Math.abs(dx)>Math.abs(dy)?(dx>0?p+1:p-1):(dy>0?p+game.n:p-game.n);
      if(Math.max(Math.abs(dx),Math.abs(dy))>.92&&game.neighbors(p).includes(neighbor)&&group.stones.has(neighbor)) continue;
      const [x,y]=xy(p),r=.47*scale;
      g.moveTo(x+r*Math.cos(part*Math.PI/32),y+r*Math.sin(part*Math.PI/32));
      g.arc(x,y,r,part*Math.PI/32,(part+1)*Math.PI/32);
    }
    g.stroke({color,width:width*.7,alpha:.6});
  };
  for(const point of new Set(atari.flatMap(group=>[...group.liberties]))) ring(point,.18,amber);
  for(const group of atari) outline(group,amber);
  const last=game.history.at(-1)?.move;
  if(last!=null&&game.board[last])ring(last,.12,game.board[last]===1?0xe6d49e:0x705c37);
  if(game.board[selected])for(const point of game.group(selected).liberties)ring(point,.12,0x247663);
  const selectedGroup=game.board[selected]?game.group(selected).stones:new Set<number>();
  const visibleCuts=cuts.filter(c=>showAll||c.point===preview?.point||c.links.some(l=>selectedGroup.has(l.i)||selectedGroup.has(l.j)));
  for(const c of visibleCuts) {
    if ((showAll && doubles.includes(c.point)) || (preview?.doubleAtari && c.point === preview.point)) continue;
    const [x,y]=xy(c.point),r=.12*scale;
    g.moveTo(x-r,y-r).lineTo(x,y).lineTo(x+r,y-r);
    g.moveTo(x,y).lineTo(x,y+r);g.stroke({color:teal,width});
  }
  for(const p of showAll?doubles:[]) {ring(p,.23,pink);ring(p,.30,pink);}
  if(preview&&!preview.error) {
    if(preview.doubleAtari&&!showAll){ring(preview.point,.23,pink);ring(preview.point,.30,pink);}
    for(const p of preview.captured){const [x,y]=xy(p),r=.16*scale;g.moveTo(x-r,y-r).lineTo(x+r,y+r).moveTo(x+r,y-r).lineTo(x-r,y+r).stroke({color:0xa55439,width});}
    for(const group of preview.atari) {outline(group,pink);for(const p of group.liberties)ring(p,.16,pink);}
    // Dashed circular ghost is visibly distinct from an actual stone.
    const [x,y]=xy(preview.point);
    for(let i=0;i<8;i++) {const a=i*Math.PI/4;g.moveTo(x+.38*scale*Math.cos(a),y+.38*scale*Math.sin(a));g.arc(x,y,.38*scale,a,a+.4);}
    g.stroke({color:game.turn===1?0x26332f:0xfff9e7,width,alpha:.8});
    for(const link of preview.cuts) for(const p of [link.i,link.j])
      if (!preview.atari.some(group => group.stones.has(p))) ring(p,.49,teal);
  }
}
