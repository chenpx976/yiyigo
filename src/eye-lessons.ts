import { Go } from './engine';

/** Authored teaching positions, not historical game records. */
export const eyeLessons = [
  { name:'花五', points:[[1,0],[0,1],[1,1],[2,1],[1,2]], key:[1,1], note:'占住十字中心，把相通的眼位分开。中心一子与外围虽未实连，却可由独立眼区相互支撑。' },
  { name:'刀五', points:[[0,0],[1,0],[0,1],[1,1],[0,2]], key:[0,1], note:'补在刀身与刀柄交接处，分出独立眼区；不是任选一个空点都能做活。' },
  { name:'花六', points:[[1,0],[0,1],[1,1],[2,1],[1,2],[2,2]], key:[1,1], note:'占住四邻相通的要点，分出三个眼区。中心一子与外围各有安全的眼区支撑。' },
] as const;
export function eyeLessonPosition(index:number) {
  const lesson=eyeLessons[index];
  if(!lesson)throw Error('Unknown eye lesson');
  const game=new Go(9),points=lesson.points.map(([x,y])=>(y+3)*9+x+3);
  const maxX=Math.max(...lesson.points.map(p=>p[0]))+4,maxY=Math.max(...lesson.points.map(p=>p[1]))+4;
  for(let y=2;y<=maxY;y++)for(let x=2;x<=maxX;x++)if(!points.includes(y*9+x))game.board[y*9+x]=1;
  return {game,selected:20,key:(lesson.key[1]+3)*9+lesson.key[0]+3};
}
