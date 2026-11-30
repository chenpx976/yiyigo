import type { Go, Color } from './engine';
import { restorePosition } from './position';

export interface EyeRegion { points:number[]; boundary:number[]; color:Color|null; chains:number[]; edge:boolean }
export interface EyeCandidate { point:number; eyes:number[][] }
export interface EyeAnalysis { anchor:number; color:Color; regions:EyeRegion[]; secure:number[][]; candidates:EyeCandidate[]; shapes:string[]; alive:boolean; note:string }

/** Empty components and actual orthogonally connected boundary chains only. */
export function eyeRegions(game:Go):EyeRegion[] {
  const chainAt=new Map<number,number>();
  for(let i=0;i<game.board.length;i++)if(game.board[i]&&!chainAt.has(i)){
    const stones=game.group(i).stones,anchor=Math.min(...stones);for(const p of stones)chainAt.set(p,anchor);
  }
  const seen=new Set<number>(),result:EyeRegion[]=[];
  for(let i=0;i<game.board.length;i++)if(!game.board[i]&&!seen.has(i)){
    const points=[i],boundary=new Set<number>();seen.add(i);
    for(let cursor=0;cursor<points.length;cursor++)for(const p of game.neighbors(points[cursor])){
      if(game.board[p])boundary.add(p);else if(!seen.has(p)){seen.add(p);points.push(p);}
    }
    const colors=new Set([...boundary].map(p=>game.board[p]));
    result.push({points,boundary:[...boundary],color:colors.size===1?[...colors][0] as Color:null,
      chains:[...new Set([...boundary].map(p=>chainAt.get(p)!))],
      edge:points.some(p=>p%game.n===0||p%game.n===game.n-1||p<game.n||p>=game.n*(game.n-1))});
  }
  return result;
}
function signature(points:number[][]):string {
  const variants:string[]=[];
  for(const swap of [false,true])for(const sx of [-1,1])for(const sy of [-1,1]){
    const q=points.map(([x,y])=>swap?[y*sx,x*sy]:[x*sx,y*sy]),mx=Math.min(...q.map(p=>p[0])),my=Math.min(...q.map(p=>p[1]));
    variants.push(q.map(([x,y])=>`${x-mx},${y-my}`).sort().join(';'));
  }
  return variants.sort()[0];
}
const patterns:[string,number[][]][]=[
  ['单点眼位',[[0,0]]],['直二',[[0,0],[1,0]]],['直三',[[0,0],[1,0],[2,0]]],['曲三',[[0,0],[1,0],[1,1]]],
  ['直四',[[0,0],[1,0],[2,0],[3,0]]],['曲四',[[0,0],[1,0],[2,0],[2,1]]],['丁四',[[0,0],[1,0],[2,0],[1,1]]],['方四',[[0,0],[1,0],[0,1],[1,1]]],
];
const shapes=new Map(patterns.map(([name,p])=>[signature(p),name]));
export function eyeShape(points:number[],n:number):string|null {
  return points.length<=4?shapes.get(signature(points.map(p=>[p%n,Math.floor(p/n)])))??null:null;
}
/** Conservative sufficient condition: two disjoint regions vital to one real chain.
 * Every point in either region must already be a liberty of that same chain.
 * No enemy stones or separate supporting chains are allowed inside/on the boundary.
 * This deliberately leaves many living shapes unclassified; failure is never death.
 */
function vitalRegions(game:Go,anchor:number,regions:EyeRegion[]):EyeRegion[] {
  if(!game.board[anchor])return [];
  const chain=game.group(anchor),color=game.board[anchor];
  return regions.filter(r=>r.color===color&&r.chains.length===1&&r.chains[0]===Math.min(...chain.stones)&&r.points.every(p=>chain.liberties.has(p)));
}
export function analyzeEyes(game:Go,selected:number):EyeAnalysis|null {
  if(selected<0||selected>=game.board.length)return null;
  const all=eyeRegions(game),containing=all.find(r=>r.points.includes(selected));
  const anchor=game.board[selected]?Math.min(...game.group(selected).stones):containing?.chains.length===1?containing.chains[0]:-1;
  if(anchor<0)return null;
  const color=game.board[anchor] as Color;
  const regions=all.filter(r=>r.color===color&&r.chains.includes(anchor)&&r.points.length<=6);
  const secure=vitalRegions(game,anchor,all).map(r=>r.points),alive=secure.length>=2,candidates:EyeCandidate[]=[];
  if(!alive&&!game.ended)for(const region of regions){
    // Restricted to named basic shapes. Shape names alone never certify life/death.
    if(region.chains.length!==1||!eyeShape(region.points,game.n))continue;
    for(const point of region.points){
      const copy=restorePosition(game);if(copy.play(point,color))continue;
      const eyes=vitalRegions(copy,anchor,eyeRegions(copy)).map(r=>r.points);
      if(eyes.length>=2)candidates.push({point,eyes});
    }
  }
  const names=[...new Set(regions.map(r=>eyeShape(r.points,game.n)).filter((v):v is string=>v!==null))];
  const note=alive?'两眼已确认：两个独立眼区均由同一实连棋块围成，并满足安全条件。':
    candidates.length?`${names.join('、')||'局部眼区'}：有分眼候选。菱形表示${color===1?"黑":"白"}方合法补一手后可确认两眼；尚未判断对手先手结果。`:
    regions.some(r=>r.chains.length>1)?'边界涉及多个未实连棋块，不能把虚连当成完整眼壁；暂不判断死活。':
    regions.length?`${names.join('、')||'局部眼区'}：暂未确认两眼或一手做活。仍可能通过外部连接、提子或劫求活，不据此判死。`:
    '未识别到封闭的小眼区；暂不判断死活。';
  return {anchor,color,regions,secure,candidates,shapes:names,alive,note};
}
