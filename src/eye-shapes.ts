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
  ['花五',[[1,0],[0,1],[1,1],[2,1],[1,2]]],
  ['刀五',[[0,0],[1,0],[0,1],[1,1],[0,2]]],
  ['花六',[[1,0],[0,1],[1,1],[2,1],[1,2],[2,2]]],
];
const shapes=new Map(patterns.map(([name,p])=>[signature(p),name]));
export function eyeShape(points:number[],n:number):string|null {
  return points.length<=6?shapes.get(signature(points.map(p=>[p%n,Math.floor(p/n)])))??null:null;
}
/** Conservative pass-alive fixed point (empty regions only).
 * A region survives only while ALL its boundary chains survive. Each chain
 * must have two regions whose EVERY point is its liberty. Repeated elimination
 * prevents an unsafe supporting stone from certifying the surrounding chain.
 * Separate chains remain separate; failure is unknown, never a death verdict.
 */
function vitalRegions(game:Go,anchor:number,regions:EyeRegion[]):EyeRegion[] {
  if(!game.board[anchor])return [];
  const color=game.board[anchor],blocks=new Map<number,Set<number>>();
  for(const region of regions)if(region.color===color)for(const id of region.chains)
    if(!blocks.has(id))blocks.set(id,game.group(id).liberties);
  let remaining=regions.filter(r=>r.color===color);
  while(true){
    const removed=[...blocks].filter(([,liberties])=>remaining.filter(r=>r.points.every(p=>liberties.has(p))).length<2).map(([id])=>id);
    if(!removed.length)break;
    for(const id of removed)blocks.delete(id);
    remaining=remaining.filter(r=>r.chains.every(id=>blocks.has(id)));
  }
  const liberties=blocks.get(Math.min(...game.group(anchor).stones));
  return liberties?remaining.filter(r=>r.points.every(p=>liberties.has(p))):[];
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
  const note=alive?'两眼已确认：至少两个独立眼区满足安全条件，参与围眼的每个实连棋块均有两眼支撑。':
    candidates.length?`${names.join('、')||'局部眼区'}：有分眼候选。菱形表示${color===1?"黑":"白"}方合法补一手后可确认两眼；可对比双方先占要点的单手变化，未搜索后续应对。`:
    regions.some(r=>r.chains.length>1)?'边界涉及多个未实连棋块，不能把虚连当成完整眼壁；暂不判断死活。':
    regions.length?`${names.join('、')||'局部眼区'}：暂未确认两眼或一手做活。仍可能通过外部连接、提子或劫求活，不据此判死。`:
    '未识别到封闭的小眼区；暂不判断死活。';
  return {anchor,color,regions,secure,candidates,shapes:names,alive,note};
}

export interface EyeAttack {
  point:number; color:Color; error:string|null; contested:number[]; secure:number[][]; captured:number[];
}
/** Hypothetical opponent-first move on a clone, retaining ko/history rules. */
export function previewEyeAttack(game:Go,eyes:EyeAnalysis,point:number):EyeAttack {
  const color:Color=eyes.color===1?2:1;
  const result:EyeAttack={point,color,error:null,contested:[],secure:[],captured:[]};
  if(!eyes.candidates.some(c=>c.point===point))return {...result,error:'此点不是当前分眼候选'};
  const copy=restorePosition(game),error=copy.play(point,color);
  if(error)return {...result,error};
  result.captured=game.board.flatMap((stone,p)=>stone&&!copy.board[p]?[p]:[]);
  result.secure=vitalRegions(copy,eyes.anchor,eyeRegions(copy)).map(r=>r.points);
  result.contested=eyes.regions.filter(r=>r.points.includes(point)).flatMap(r=>r.points)
    .filter(p=>!copy.board[p]&&!result.secure.some(r=>r.includes(p)));
  return result;
}
