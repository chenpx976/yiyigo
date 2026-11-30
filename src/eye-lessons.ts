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

/** One illustrative line per shape, not a forced life/death solution. Null is an explicit pass. */
export const eyeReplyLines:ReadonlyArray<ReadonlyArray<readonly [number,number]|null>>=[
  [[1,1],[1,0],[0,1],[2,1],null,[1,2],[1,1]],
  [[0,1],[0,2],[0,0],[1,0],null,[1,1],[0,1]],
  [[1,1],[1,0],[0,1],[1,2],[2,1],[2,2],[1,1]],
];
export function eyeReplyPosition(index:number,step:number) {
  const line=eyeReplyLines[index];
  if(!line||!Number.isInteger(step)||step<0||step>line.length)throw Error('Invalid eye lesson step');
  const position=eyeLessonPosition(index),{game}=position;
  game.turn=2;
  for(let i=0;i<step;i++){
    const p=line[i],error=game.play(p?(p[1]+3)*9+p[0]+3:null);
    if(error)throw Error(`Eye lesson ${index}, step ${i+1}: ${error}`);
  }
  const notes=[
    '示例变化，不是唯一应手或强制死活结论。白先抢点，观察黑尝试提子之后留下的眼形。',
    '白占住分眼要点。空点虽然还在，眼区已被侵入，不能把每个空点都当作真眼。',
    '黑在眼内补棋，尝试缩小白棋的气；这一步也消耗了自己的眼位。',
    '白延长侵入棋块，维持连通的破眼形状；黑还没有分出两个安全眼区。',
    '黑继续缩气。眼内空间进一步变小；能提掉白子，并不等于能做出两眼。',
    index===2?'白继续延长，留下最后一气。接下来观察黑提子后空出来的形状。':'白停一手，示范让黑提子的后果；这里省略外部应对，不代表白的唯一或最佳选择。',
    index===2?'黑提掉三子，留下直三。白仍有先占中心的机会，不能把提子当成已经做活。':'黑提掉两子，只留下相通的两个眼位，仍不是两个独立的眼。',
    '白再次进入要点，黑仍未确认两眼。这条示例说明：提子与做活是两回事；外围逃出、连接和其他应对仍需另看。',
  ];
  return {...position,note:notes[step],total:line.length};
}
