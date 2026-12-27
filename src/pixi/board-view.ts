import { analyzeEyes, previewEyeAttack, type EyeAttack, type EyeAnalysis } from "../eye-shapes";
import { Go } from '../engine';
import { coord } from '../position';
import { surfaceModel, type SurfaceModel } from '../surface-model';
import { analyzeConnections, type ConnectionState } from '../connection-state';
import type { SurfaceTransition } from '../surface-transition';
import { atariGroups, cutCandidates, previewMove, type MoveHint } from '../tactical-hints';
import { InfluenceTransition } from '../influence-transition';
import { PixiBoardRenderer } from './pixi-board-renderer';
import { PixiPerformance } from './pixi-performance';

/** DOM hit targets preserve keyboard/accessibility; Pixi owns every painted layer. */
export class BoardView {
  private renderer = new PixiBoardRenderer();
  private game = new Go(9);
  private key = '';
  private selected = -1;
  private pinned = -1;
  private focusIndex = 0;
  private interactive = true;
  private showAll = false;
  private showEyes = true;
  private eyeDemo:EyeAnalysis|null = null;
  private eyeAttack:EyeAttack|null = null;
  private eyeCache = new Map<number, EyeAnalysis|null>();
  private connections = new Map<string, ConnectionState>();
  private surfaces = new Map<string, SurfaceTransition>();
  private analysis = analyzeConnections(this.game);
  private model!: SurfaceModel;
  private influence = new InfluenceTransition();
  private quiet=false;
  private showDanger=true;
  setDanger(value:boolean){this.showDanger=value;if(this.ready){this.paintHints();this.draw();}}
  private atari = atariGroups(this.game);
  private cuts = cutCandidates(this.game);
  private previews = new Map<number, MoveHint>();
  private doubles: number[] | null = null;
  private time = 0;
  private deadline = 0;
  private frame = 0;
  private lastFrame = 0;
  private disposed = false;
  private ready = false;
  private visible = true;
  private size = 0;
  private reduced = matchMedia('(prefers-reduced-motion: reduce)');
  private hits = document.createElement('div');
  private buttons: HTMLButtonElement[] = [];
  private resizeObserver!: ResizeObserver;
  private intersectionObserver!: IntersectionObserver;
  private monitor = new PixiPerformance(document.getElementById('fps-panels')!, document.getElementById('fps-reading')!);
  constructor(private host: HTMLElement, private onPlay: (i:number)=>void, private onInspect:(i:number)=>void) {}
  async init() {
    const canvas = document.createElement('canvas');
    canvas.setAttribute('aria-hidden','true');
    this.host.append(canvas);
    try { await this.renderer.init(canvas); }
    catch(error) { canvas.remove(); throw error; }
    if(this.disposed){this.renderer.dispose();canvas.remove();return;}
    this.ready = true;
    this.hits.className = 'board-hits';
    this.hits.setAttribute('role','group');this.hits.setAttribute('aria-label','围棋棋盘');
    this.hits.setAttribute('aria-description','方向键移动，Home 和 End 移至行首行尾，Ctrl 加 Home 或 End 移至棋盘首尾，回车选择或落子，Escape 取消选择。');
    this.host.append(this.hits);
    this.resizeObserver = new ResizeObserver(()=>this.resize());this.resizeObserver.observe(this.host);
    this.intersectionObserver = new IntersectionObserver(entries=>{this.visible=entries[0].isIntersecting;this.visibility();});this.intersectionObserver.observe(this.host);
    document.addEventListener('visibilitychange',this.visibility);
    this.reduced.addEventListener('change',this.motion);
    this.host.dataset.renderer='pixi-webgl';
  }
  private motion = () => {this.time=this.deadline;this.render(this.game,this.selected,false,this.interactive,this.quiet);};
  private visibility = () => {
    cancelAnimationFrame(this.frame);this.frame=0;this.lastFrame=0;this.monitor.rest();
    if(!document.hidden&&this.visible&&this.ready){this.time=this.deadline;this.rebuild(false,'sample');this.draw();}
  };
  private resize() {
    if(!this.ready||this.disposed)return;
    const width=this.host.clientWidth;
    const size=Math.max(1,Math.min(1224,Math.round(width*Math.min(devicePixelRatio||1,1.5))));
    if(size===this.size)return;
    this.size=size;this.renderer.setSize(size);this.host.dataset.renderScale=(size/Math.max(1,width)).toFixed(2);this.draw();
  }
  render(game:Go, selected:number, animate=false, interactive=true, quiet=false) {
    this.quiet=quiet;
    if(!this.ready||this.disposed)return;
    const key=`${game.n}:${game.turn}:${game.board.join('')}`;
    const resized=game.n!==this.game.n;
    const changed=key!==this.key;
    this.eyeDemo=null;
    this.game=game;this.selected=selected;this.pinned=selected;this.interactive=interactive;
    if(resized){this.connections.clear();this.surfaces.clear();}
    const moving=changed&&animate&&!resized&&!this.reduced.matches;
    if(changed){
      this.analysis=analyzeConnections(game);this.atari=atariGroups(game);this.cuts=cutCandidates(game);
      this.previews.clear();this.eyeCache.clear();this.doubles=null;
    }
    this.influence.update(game,this.time,moving);
    if(!moving&&changed)this.time=this.deadline;
    this.model=surfaceModel(game,selected,moving,this.time,!this.reduced.matches,this.connections,this.surfaces,
      changed?(moving?'retarget':'reset'):'sample',this.analysis);
    if(moving)this.deadline=this.time+.72;
    else if(changed)this.deadline=this.time;
    this.key=key;
    this.renderer.setView(game.n,[(game.n-1)/2,(game.n-1)/2],game.n+1);
    this.buildHits();this.paintHints();this.resize();this.draw();
    this.host.dataset.size=String(game.n);
    this.host.dataset.stoneCount=String(game.board.filter(Boolean).length);
  }
  private rebuild(animate:boolean,mode:'sample'|'reset') {
    this.model=surfaceModel(this.game,this.selected,animate,this.time,!this.reduced.matches,this.connections,this.surfaces,mode,this.analysis);
  }
  private hint(i:number) {
    let result=this.previews.get(i);if(!result){result=previewMove(this.game,i,this.cuts);this.previews.set(i,result);}return result;
  }
  setEyes(value:boolean){this.eyeDemo=null;this.showEyes=value;if(this.ready){this.paintHints();this.draw();}}
  demonstrateEye() {
    if(!this.ready||this.disposed)return;
    const eyes=this.eyeCache.get(this.selected);
    this.eyeAttack=null;
    this.eyeDemo=this.eyeDemo?null:eyes?.candidates.length?eyes:null;
    this.paintHints();this.draw();
  }
  setEyeSide(opponent:boolean) {
    if(!this.ready||this.disposed||!this.eyeDemo)return;
    this.eyeAttack=opponent?previewEyeAttack(this.game,this.eyeDemo,this.eyeDemo.candidates[0].point):null;
    this.paintHints();this.draw();
  }
  setHints(value:boolean){this.showAll=value;if(this.ready){this.paintHints();this.draw();}}
  setMonitor(value:boolean){this.monitor.setEnabled(value);}
  private paintHints() {
    if(this.showAll&&this.doubles===null){this.doubles=[];for(let i=0;i<this.game.board.length;i++)if(!this.game.board[i]&&this.hint(i).doubleAtari)this.doubles.push(i);}
    const preview=this.interactive&&this.selected>=0&&!this.game.board[this.selected]?this.hint(this.selected):null;
    let eyes:EyeAnalysis|null=null;
    if(!this.quiet&&this.showEyes&&this.selected>=0){
      if(!this.eyeCache.has(this.selected)){
        const result=analyzeEyes(this.game,this.selected);this.eyeCache.set(this.selected,result);
        if(result){
          for(const point of this.game.group(result.anchor).stones)this.eyeCache.set(point,result);
          for(const region of result.regions)if(region.chains.length===1)for(const point of region.points)this.eyeCache.set(point,result);
        }
      }
      eyes=this.eyeCache.get(this.selected)??null;
    }
    if(this.eyeDemo)eyes=this.eyeDemo;
    const demo=this.eyeDemo?.candidates[0];
    const attack=demo?this.eyeAttack:null;
    const comparison=document.getElementById('eye-comparison');
    if(comparison)comparison.hidden=!demo;
    document.getElementById('eye-own-first')?.setAttribute('aria-pressed',String(!!demo&&!attack));
    document.getElementById('eye-opponent-first')?.setAttribute('aria-pressed',String(!!attack));
    this.host.dataset.eyeDemoSide=demo?(attack?'opponent':'owner'):'none';
    this.host.dataset.eyeDemoSafe=String(demo?(attack?attack.secure.length:demo.eyes.length):0);
    const toggle=document.getElementById('eye-demo') as HTMLButtonElement|null;
    if(toggle){toggle.hidden=!eyes?.candidates.length;toggle.textContent=demo?'收起演示':'演示关键一手';toggle.setAttribute('aria-pressed',String(!!demo));}
    const caption=document.getElementById('eye-demo-caption');
    if(caption){caption.hidden=!demo;caption.textContent=demo&&eyes?`演示 · 假设${eyes.color===1?'黑':'白'}先在 ${coord(demo.point,this.game.n)} 补棋，形成 ${demo.eyes.length} 个安全眼区。虚线棋子未落入实局。`:'';}
    if(caption&&attack)caption.textContent=attack.error?`对手先手无法演示：${attack.error}。未落子。`:
      `对手先手 · 假设${attack.color===1?'黑':'白'}先占 ${coord(attack.point,this.game.n)}，抢占分眼要点。${attack.secure.length>=2?'本方仍有安全眼区支撑。':'原眼区受侵入，未确认本方两眼；红色叉号表示受影响的空点，不是死棋标记。'}${attack.captured.length?`提走 ${attack.captured.length} 子（棋上叉号）。`:''}仅演示这一手，不判全局生死；虚线棋子未落入实局。`;
    this.host.dataset.eyeDemo=String(demo?.point??-1);
    const description=document.getElementById('eye-description');
    if(description)description.textContent=attack&&caption?caption.textContent:eyes?eyes.note:'选中棋块或封闭空点，查看眼区与分眼候选。';
    this.host.dataset.eyeRegions=String(eyes?.regions.length??0);
    this.host.dataset.eyeCandidates=String(eyes?.candidates.length??0);
    this.host.dataset.twoEyes=String(eyes?.alive??false);
    this.renderer.setHints({eyes,eyeDemo:demo?.point,eyeAttack:attack,game:this.game,atari:this.quiet||!this.showDanger?[]:this.atari,cuts:this.quiet?[]:this.cuts,preview,selected:this.quiet?this.pinned:this.selected,showAll:!this.quiet&&this.showAll,doubles:this.quiet?[]:this.doubles??[]});
    this.host.dataset.atari=String(this.atari.length);
    this.host.dataset.doubleAtari=String(preview?.doubleAtari??false);
    this.host.dataset.cuts=String(this.cuts.length);
  }
  private focus(i:number) {
    if(i===this.selected)return;
    this.selected=i;this.rebuild(false,'sample');this.paintHints();this.draw();
  }
  private draw() {
    if(!this.model||!this.ready||this.disposed||document.hidden||!this.visible)return;
    const start=performance.now();
    this.renderer.setInfluence(this.influence,this.time);
    this.renderer.update(this.model,this.time);this.renderer.render();
    this.monitor.record(start,performance.now());this.host.dataset.draws=String(this.renderer.draws);
    this.host.dataset.buildMs=this.renderer.buildMs.toFixed(2);
    if(this.time<this.deadline&&!this.reduced.matches&&!this.frame)this.frame=requestAnimationFrame(this.tick);
  }
  private tick = (now:number) => {
    this.frame=0;if(this.disposed||document.hidden||!this.visible)return;
    if(this.lastFrame&&now-this.lastFrame<1000/30){this.frame=requestAnimationFrame(this.tick);return;}
    const dt=this.lastFrame?Math.min(.1,(now-this.lastFrame)/1000):1/30;this.lastFrame=now;
    this.time=Math.min(this.deadline,this.time+dt);
    if(this.time>=this.deadline){this.lastFrame=0;this.rebuild(false,'sample');}
    this.draw();
  };
  private buildHits() {
    const n=this.game.n,span=n+1;
    if(this.buttons.length!==n*n){
      this.hits.replaceChildren();this.buttons=[];this.focusIndex=0;
      for(let i=0;i<n*n;i++){
        const button=document.createElement('button');button.type='button';button.className='intersection';
        Object.assign(button.style,{left:`${(i%n+.5)/span*100}%`,top:`${(Math.floor(i/n)+.5)/span*100}%`,width:`${100/span}%`,height:`${100/span}%`});
        button.tabIndex=i===this.focusIndex?0:-1;
        button.onclick=()=>{this.eyeDemo=null;this.onPlay(i);this.paintHints();this.draw();};
        button.onpointerenter=e=>{if(e.pointerType==='mouse'){this.focus(i);this.onInspect(i);}};
        button.onpointerleave=e=>{if(e.pointerType==='mouse'&&!(e.relatedTarget instanceof Node&&this.hits.contains(e.relatedTarget)))this.focus(this.pinned);};
        button.onfocus=()=>{
          if(this.focusIndex!==i){this.buttons[this.focusIndex].tabIndex=-1;button.tabIndex=0;this.focusIndex=i;}
          this.focus(i);this.onInspect(i);
        };
        button.onkeydown=e=>{
          if(e.key==='Escape'){this.eyeDemo=null;this.pinned=-1;this.focus(-1);return;}
          const x=i%n,y=Math.floor(i/n);let next=i;
          if(e.key==='ArrowLeft')next=y*n+Math.max(0,x-1);
          else if(e.key==='ArrowRight')next=y*n+Math.min(n-1,x+1);
          else if(e.key==='ArrowUp')next=Math.max(0,y-1)*n+x;
          else if(e.key==='ArrowDown')next=Math.min(n-1,y+1)*n+x;
          else if(e.key==='Home')next=e.ctrlKey?0:y*n;
          else if(e.key==='End')next=e.ctrlKey?n*n-1:y*n+n-1;
          else return;
          e.preventDefault();this.buttons[next].focus();
        };
        this.buttons.push(button);this.hits.append(button);
      }
    }
    this.buttons.forEach((button,i)=>{
      const label=`${coord(i,n)} ${this.game.board[i]===1?'黑棋':this.game.board[i]===2?'白棋':'空点'}`;
      if(button.getAttribute('aria-label')!==label)button.setAttribute('aria-label',label);
    });
  }
  destroy() {
    if(this.disposed)return;this.disposed=true;cancelAnimationFrame(this.frame);this.frame=0;
    this.resizeObserver?.disconnect();this.intersectionObserver?.disconnect();
    document.removeEventListener('visibilitychange',this.visibility);this.reduced.removeEventListener('change',this.motion);
    this.monitor.dispose();this.hits.remove();if(this.ready){this.renderer.dispose();}
    this.connections.clear();this.surfaces.clear();this.previews.clear();this.eyeCache.clear();
  }
}
