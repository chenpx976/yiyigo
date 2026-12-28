import { areaTotals } from "./benson";
import { EnginePool } from "./ai-plan";
import { confirmAction } from "./confirm-action";
import { engineStatus } from "./engine-status";
import {recordStops} from "./record-stops";
import { setupPreferences, type Opponent } from "./preferences";
import { setupMenuPickers } from "./menu-picker";
import { botLevel, setupEngineDownload, reportEngineError } from "./engine-download";
import { CoachPanel, engineLabel } from "./coach-panel";
import type { Advice, Recommendation } from "./kata";
import { BoardMarks } from "./lessons/marks";
import { Teacher } from "./lessons/teacher";
import { eyeLessons, eyeLessonPosition, eyeReplyPosition } from "./eye-lessons";
import { StoneSound } from "./stone-sound";
import { setupPwa } from "./pwa";
import { setupInterface } from "./interface";
import { gameRecords as records, recordLabel } from "./game-catalog";
import "./style.css";
import { Go, analyzeMove, gameFromKifu } from "./engine";
import type { Kifu } from "./engine";
import { BoardView } from "./pixi/board-view";
import { coord, groups, localSituation } from "./position";
import { RecordLoader, restoreSavedGame, serializeSGF } from "./record-io";
import { setupMovePreview } from "./move-preview";
import { setupLayout, showRecentMoves } from "./layout";
import "./assists.css";
setupLayout();
const get = <T extends HTMLElement = HTMLElement>(id: string) => {
  const e = document.getElementById(id);
  if (!e) throw Error(`Missing #${id}`);
  return e as T;
};
let opponent: Opponent = "human";
const games = get<HTMLSelectElement>("games"),
  timeline = get<HTMLInputElement>("timeline");
for (const n of [9, 13, 19]) {
  const group = document.createElement("optgroup");
  group.label = `${n} 路 · ${records.filter(r => r.n === n).length} 局`;
  records.forEach((r, i) => { if (r.n === n) group.append(new Option(recordLabel(r), String(i))); });
  games.append(group);
}
games.value = "0";
let game = new Go(9),
  savedGame = game,
  review = false,
  kifu: Kifu | null = null,
  cursor = 0,
  selected = -1;
let lessonIndex=-1,lessonStep=-1;
let lessonReturn:{game:Go;review:boolean;kifu:Kifu|null;cursor:number;selected:number;status:string}|null=null;
let auto: ReturnType<typeof setInterval> | null = null,
  worker: Worker | null = null,
  requestId = 0,
  recordLoader = new RecordLoader(),
  sound = false;
let pendingSeek: { frame: number; target: number; record: Kifu } | null = null;
const stoneSound=new StoneSound();
let saveFailed = false;
let statusText = get("status").textContent || "";
const msg = (s: string) => {
  statusText = s;
  get("status").textContent = s + (saveFailed ? " 浏览器存储不可用；可导出 SGF 保存本局。" : "");
};
setupPwa(()=>persist(review?savedGame:game));
const board = new BoardView(get("board"), activate, i=>{if(!teacher.active)inspect(i)});
const marks = new BoardMarks(()=>{stop();teacher.pauseForMarks()});
const teacher = new Teacher((g,pin,animate,quiet)=>{
  marks.sync(g);
  board.render(g,pin,animate,!quiet,quiet);
}, exitCourse, ping);
const pool=new EnginePool(createWorker);
let botTimer:ReturnType<typeof setTimeout>|undefined;
function createWorker(){
  return new Worker(new URL("./bot.worker.ts", import.meta.url), {type:"module"});
}
const shortLesson=()=>review ? pairOnly.review : pairOnly.play;
const {profiles,plans,features,pairOnly,prepare}=setupPreferences({
  current:()=>({n:game.n,opponent,scope:review?"review":"play"}),
  start:newGame,
  rangeChanged:()=>{
    showRecentMoves(game, shortLesson());
    coach.refreshRange();
  },
  refreshFeatures:key=>coach.refreshFeatures(key),
  changed:(scope,botChanged)=>{
    if(teacher.active || lessonReturn || scope !== (review?"review":"play"))return;
    if(worker && !botChanged)return;
    update();
    if(!review && botChanged) scheduleBot(true);
  },
  download:setupEngineDownload(pool.take,pool.release),
});
const mode=get<HTMLSelectElement>("playback-mode");
let speed=1;
let recordIntro="";
const stops=new WeakMap<Kifu,Map<number,string>>();
const coach=new CoachPanel({
  refreshPlayer,
  speed:()=>review?speed:1,
  show:(g,i)=>{
    board.render(g,i,true,!review);
    if(i>=0&&g===game)inspect(i);
    else get("position-label").textContent=g===game?"触碰棋盘，感受局部":"试下演示 · 原局保留";
  },
  pause:()=>{flushSeek();stop()},
  practice:(id,step)=>enterCourse(()=>teacher.open(id,step)),
  shortLesson,
  features:()=>review ? features.review : features.play,
  profile:()=>profiles.play,
  plan:()=>review?plans.review:plans.play,
  record:()=>review && !lessonReturn && kifu ? {moves:kifu.moves, cursor, intro:recordIntro, playing:!!auto} : undefined,
  worker:pool.take, release:pool.release,
  komi:()=>{
    const km=Number(kifu?.root.KM?.[0]);
    return review&&Number.isFinite(km)?km:7.5;
  }
});
const preview = setupMovePreview({
  worker:pool.take,release:pool.release,
  interrupt:()=>coach.interrupt(),
  resume:()=>coach.updatePoints(),
  game:()=>game,
  render:(position,point)=>board.render(position,point,false,position===game),
  score:point=>coach.candidateScore(point),
  warn:msg,
  confirm:point=>{
    if (!review && !teacher.active && !worker && (opponent !== "bot" || game.turn===1)) move(point);
  }
});
get("focus-toggle").addEventListener("click",preview.cancel);
get("live-features").addEventListener("change",event=>{
  const input=event.target as HTMLInputElement;
  if(input.checked && input.dataset.feature!=="points" && get("coach").hidden && !document.body.classList.contains("focus-mode"))coach.open();
});
function enterCourse(start:()=>void){
  preview.cancel();
  coach.close();
  coach.suspendPoints();
  if(lessonReturn)closeLesson();
  cancelBot();stop();recordLoader.cancel();
  start();
  syncMode();
}
function exitCourse(){
  if(!teacher.active)return;
  teacher.close();
  syncMode();update();scheduleBot();
  if(review&&!kifu)void loadRecord();
}
get("learn-tab").onclick=()=>{
  if(teacher.active)get("catalog").click();
  else enterCourse(()=>teacher.resume());
};
get("learn-eyes").onclick=()=>{
  get<HTMLDialogElement>("insight-dialog").close();
  enterCourse(()=>teacher.open(8,0));
};
get("guess-move").onclick=()=>{
  get<HTMLDialogElement>("record-dialog").close();
  flushSeek();
  if(kifu&&cursor<kifu.moves.length)enterCourse(()=>teacher.guess(kifu!,cursor));
};
get("eye-demo").onclick=()=>board.demonstrateEye();
get("eye-own-first").onclick=()=>board.setEyeSide(false);
get("eye-opponent-first").onclick=()=>board.setEyeSide(true);
const dangerOptions = ["danger-toggle","danger-setting"].map(id=>get<HTMLInputElement>(id));
function showDanger(value:boolean) {
  board.setDanger(value);
  for(const option of dangerOptions)option.checked=value;
}
try { showDanger(localStorage.getItem("yiyigo-danger")!=="off"); } catch { showDanger(true); }
for(const option of dangerOptions)option.onchange=()=>{
  showDanger(option.checked);
  try { localStorage.setItem("yiyigo-danger",option.checked?"on":"off"); } catch {get("pref-warning").hidden=false}
};
for(const [id,apply] of [["eye-hints",(v:boolean)=>board.setEyes(v)],["tactical-hints",(v:boolean)=>board.setHints(v)]] as const){
  const input=get<HTMLInputElement>(id);
  try {const value=localStorage.getItem("yiyigo-"+id);if(value!==null)input.checked=value==="on"}catch{}
  apply(input.checked);
  input.onchange=()=>{
    apply(input.checked);
    try{localStorage.setItem("yiyigo-"+id,input.checked?"on":"off")}catch{get("pref-warning").hidden=false}
  };
}
get<HTMLInputElement>("fps-toggle").onchange = event => board.setMonitor((event.target as HTMLInputElement).checked);
function cancelBot() {
  clearTimeout(botTimer);
  requestId++;
  worker?.terminate();
  worker = null;
}
function stop() {
  coach.pauseLesson();
  coach.cancelGuess();
  if (pendingSeek) cancelAnimationFrame(pendingSeek.frame);
  pendingSeek = null;
  if (auto) {
    clearInterval(auto);
  }
  auto = null;
  refreshPlayer();
}
function persist(position:Go=game) {
  try {
    localStorage.setItem(
      "yiyigo-v1",
      JSON.stringify({
        sgf: serializeSGF(position),
        opponent,
      }),
    );
    saveFailed = false;
  } catch {
    saveFailed = true;
  }
  msg(statusText);
  return !saveFailed;
}
function ping() { if(sound)void stoneSound.play(); }
function local(i: number) {
  const context = localSituation(game, i);
  get("local-title").textContent = `${context.zone} · 第 ${context.line} 路`;
  get("local-text").textContent = context.note;
  get("local-fight").textContent = context.summary;
  get("position-label").textContent = `${coord(i, game.n)} · ${context.zone}`;
}
function inspect(i: number) {
  local(i);
  if (game.board[i]) {
    const chain = game.group(i);
    get("position-label").textContent = coord(i,game.n)+" · "+chain.liberties.size+" 气";
    get("group-title").textContent =
      `${game.board[i] === 1 ? "黑" : "白"}棋 · ${chain.stones.size} 子 · ${chain.liberties.size} 口气`;
    get("group-text").textContent =
      chain.liberties.size === 1
        ? `最后一气在 ${coord([...chain.liberties][0], game.n)}。可考虑逃出、连接或反提，不能只凭一气判定死棋。`
        : "亮起的空点是整块棋共用的气；斜连与跳连不合并气数。";
    return;
  }
  if (review || game.ended) {
    get("group-title").textContent = "看局部，也看全盘";
    get("group-text").textContent =
      "角边帮助围地，具体战斗仍要看气、断点和出路。";
    return;
  }
  const a = analyzeMove(game, i);
  get("group-title").textContent = a.error
    ? "此处暂时不能落子"
    : a.captured.length
      ? `这一手可提 ${a.captured.length} 子`
      : a.rescued.length
        ? `这 ${a.rescued.length} 子暂时脱离打吃`
        : a.atari.length
          ? `这一手打吃 ${a.atari.length} 子`
          : `落子后 ${a.liberties} 口气`;
  get("group-text").textContent =
    a.error ||
    (a.liberties === 1
      ? "落下后自己只剩一气，请先看对方是否能提。"
      : a.rescued.length
        ? "落子后气数增加，但不代表后续已经安全做活。"
        : a.connected > 1
          ? `这一手实际接起 ${a.connected} 块棋，气会合并去重。`
          : a.captured.length
            ? "叉号标记的是合法落子后会被提走的棋子。"
            : "这是单手变化的准确气数；后续征子、死活尚未搜索。");
}
function update(animate = false,engine?:string,reply?:Recommendation,analysis?:Advice) {
  preview.reset();
  showRecentMoves(game, shortLesson());
  marks.sync(game);
  board.render(game, selected, animate, !review);
  coach.sync(game,selected,!review&&opponent==="bot",!!lessonReturn||(review&&!kifu),engine,reply,analysis);
  get("eye-lesson-note").hidden=lessonStep>=0;
  get("lesson-line-start").hidden=!lessonReturn||lessonStep>=0;
  get("lesson-line-controls").hidden=!lessonReturn||lessonStep<0;
  get("board").dataset.lessonStep=String(lessonStep);
  if(lessonReturn&&lessonStep>=0){
    const frame=eyeReplyPosition(lessonIndex,lessonStep);
    get("lesson-line-note").textContent=`第 ${lessonStep} / ${frame.total} 手 · ${frame.note}`;
    get<HTMLButtonElement>("lesson-line-prev").disabled=lessonStep===0;
    get<HTMLButtonElement>("lesson-line-next").disabled=lessonStep===frame.total;
  }
  get("turn").textContent = game.ended
    ? "双方停着 · 本局结束"
    : game.turn === 1
      ? "黑棋落子"
      : "白棋落子";
  get("turn-stone").className = `stone ${game.turn === 1 ? "black" : "white"}`;
  get("move").textContent =
    `第 ${game.history.length + 1} 手 · ${lessonReturn ? "做活教学示例" : review ? "真实棋谱回放" : opponent === "bot" ? "小弈陪练" : "同屏双人对弈"}`;
  get("cap-b").textContent = String(game.captures[1]);
  get("cap-w").textContent = String(game.captures[2]);
  get("board-label").textContent =
    `${game.n} 路 · ${lessonReturn ? "做活教学示例" : review ? "名局回响" : "一方天地"}`;
  get<HTMLButtonElement>("undo").disabled = !game.history.length;
  get<HTMLButtonElement>("pass").disabled =
    game.ended || (!review && opponent === "bot" && game.turn === 2);
  const canReplay = review && !!kifu?.moves.length;
  get<HTMLButtonElement>("prev").disabled = !canReplay || cursor <= 0;
  get<HTMLButtonElement>("guess-move").disabled = get<HTMLButtonElement>("next").disabled = !canReplay || cursor >= (kifu?.moves.length ?? 0);
  refreshPlayer();
  get<HTMLButtonElement>("auto").disabled = !canReplay;
  timeline.disabled = !canReplay;
  if (review && kifu) {
    timeline.value = String(cursor);
    const progress = `第 ${cursor} / ${kifu.moves.length} 手`;
    timeline.setAttribute('aria-valuetext', progress);
    get("review-count").textContent = progress;
  } else {
    timeline.removeAttribute('aria-valuetext');
  }
  get("play-panel").dataset.opponent=opponent;
  const focus = selected >= 0 ? selected : game.history.at(-1)?.move;
  if (focus != null) inspect(focus);
  else {
    get("group-title").textContent = "一子落下，彼此呼应";
    get("group-text").textContent = "悬停空点预览变化，轻点棋子查看共用的气。";
    get("local-title").textContent = "金角银边，先顾急所";
    get("local-text").textContent =
      game.n === 9
        ? "九路棋盘紧凑，中央也很重要。围地效率与局部战斗要一起看。"
        : "角借两条边、边借一条边，围地通常更省子。三、四路常兼顾地与势。";
    get("local-fight").textContent =
      "边界不是气；被围住的棋子仍要有真实空点才能存活。";
    get("position-label").textContent = "触碰棋盘，感受局部";
  }
}
function activate(i: number) {
  if(coach.trial||coach.pick(i))return;
  if(marks.click(i))return;
  if(teacher.active){teacher.activate(i);return}
  if (game.board[i]) {
    selected = i;
    update();
    if (!lessonReturn && !document.body.classList.contains("focus-mode") && get("coach").hidden) coach.open();
    return;
  }
  if (review) {
    msg(lessonReturn?"教学示例不会落子；点击演示关键一手查看分眼。":"正在回看名局；切回自由对弈可继续你的棋局。");
    return;
  }
  if (worker || (opponent === "bot" && game.turn === 2)) return;
  if (preview.enabled && !game.ended) {
    coach.pauseLesson();
    if (preview.select(i)) return;
  }
  move(i);
}
function move(i: number | null,engine?:string,reply?:Recommendation,analysis?:Advice) {
  const before = game.captures[game.turn],
    color = game.turn,
    error = game.play(i);
  if (error) {
    msg(error);
    return;
  }
  selected = -1;
  if(i!==null)ping();
  update(true,engine,reply,analysis);
  persist();
  const captured = game.captures[color] - before;
  if (game.ended) {
    if(!document.body.classList.contains("focus-mode"))coach.open();
    const score = areaTotals(game,7.5);
    msg(
      `双方停着。面积粗计：黑 ${score[1]}，白 ${score[2]}（贴 7.5）。已计入能确认的眼内死子。有争议可悔棋继续下。`,
    );
    return;
  }
  const danger = i===null ? undefined : groups(game).find(group =>
    group.liberties.size===1 && (group.stones.has(i)||game.neighbors(i).some(p=>group.stones.has(p))));
  if(danger && get<HTMLInputElement>("danger-setting").checked){
    const liberty=coord([...danger.liberties][0],game.n);
    msg(`${danger.color===1?"黑":"白"}棋被打吃，金圈标出最后一口气 ${liberty}。`);
  } else if (captured) msg(`提掉 ${captured} 子，空点重新成为气。`);
  else if (i===null) msg("已停一手。双方连续停着后结束。");
  else {
    const chain=game.group(i);
    const stones=chain.stones.size;
    msg(`${color===1?"黑":"白"} ${coord(i,game.n)} · ${stones===1?"这颗棋有":stones+" 颗棋共用"} ${chain.liberties.size} 口气`);
  }
  if(engine?.includes("降级"))msg(engine+"。"+statusText);
  scheduleBot();
}
async function scheduleBot(prepare=false) {
  cancelBot();
  if (document.hidden || review || game.ended || opponent !== "bot") return;
  if(game.turn!==2){
    if(profiles.play.level==="b20" && prepare)void botLevel();
    return;
  }
  const id = requestId;
  const requested=profiles.play.level;
  const level=requested==="b20"?await botLevel():requested;
  if(id!==requestId||review||document.hidden)return;
  function failBot(message: string) {
    if (id !== requestId || review) return;
    cancelBot();
    opponent = "human";
    update();
    persist();
    engineStatus.fail(message,"双人对弈");
    msg(message);
  }
  try {
    engineStatus.start({...profiles.play,level});
    worker = pool.take(level);
    botTimer=setTimeout(()=>failBot("陪练响应超时，已切换双人，可继续落子。"),profiles.play.level==="b20"?130000:profiles.play.level==="b15"?70000:30000);
  } catch {
    failBot("浏览器未能启动陪练，已切换双人。");
    return;
  }
  msg(requested!==level?"暂用 b10 应棋，点击引擎查看 b20 下载进度。":"小弈正在考虑救急、提子与局部连接……");
  worker.onmessage = (
    event: MessageEvent<Advice & { id: number; error?: string }>,
  ) => {
    if (id !== requestId || event.data.id !== id || review) return;
    reportEngineError(event.data.error || event.data.warning,level);
    if (event.data.error) {
      failBot("陪练计算失败，已切换双人，可继续落子。");
      return;
    }
    if(event.data.move!==null&&analyzeMove(game,event.data.move).error){
      failBot("陪练返回无效落点，已切换双人。");
      return;
    }
    if(event.data.warning && event.data.engine==="rave") worker!.terminate();
    else pool.release(worker!);
    worker=null;
    cancelBot();
    if(requested!==level && event.data.engine===level)event.data.temporary=true;
    move(event.data.move,event.data.temporary?"暂用 KataGo b10":engineLabel(event.data.engine,profiles.play.level),event.data.response,event.data);
  };
  worker.onerror = e => {reportEngineError(e.message,level);failBot("浏览器未能启动陪练，已切换双人。")};
  worker.postMessage({
    id,bot:true,...profiles.play,level,temporary:requested!==level,base:new URL(import.meta.env.BASE_URL,document.baseURI).href,
    position: {
      n: game.n,
      board: game.board,
      turn: game.turn,
      history: game.history,
      captures: game.captures,
      passes: game.passes,
      ended: game.ended,
    },
  });
}
function syncMode() {
  get("eye-lesson-banner").hidden=!lessonReturn;
  document.querySelector<HTMLElement>('.review-top')!.hidden=!!lessonReturn;
  document.querySelector<HTMLElement>('.review-transport')!.hidden=!!lessonReturn;
  get("play-panel").hidden = review;
  get("review-panel").hidden = !review;
  for (const [id, active] of [["play-tab", !review&&!lessonReturn&&!teacher.active], ["review-tab", review&&!lessonReturn&&!teacher.active], ["learn-tab",teacher.active]] as const) {
    get(id).classList.toggle("active", active);
    get(id).setAttribute("aria-pressed", String(active));
  }
  if(!lessonReturn)document.dispatchEvent(new Event("modechange"));
}
function closeLesson() {
  if(!lessonReturn)return;
  const previous=lessonReturn;lessonReturn=null;lessonIndex=lessonStep=-1;
  game=previous.game;review=previous.review;kifu=previous.kifu;cursor=previous.cursor;selected=previous.selected;
  syncMode();update();msg(previous.status);scheduleBot();
  if(review&&!kifu)void loadRecord();
}
get("eye-lesson-exit").onclick=closeLesson;
function seekLesson(step:number){
  if(!lessonReturn)return;
  const frame=eyeReplyPosition(lessonIndex,step);
  const forward=step>lessonStep;
  lessonStep=step;game=frame.game;selected=frame.selected;update();
  if(forward&&game.history.at(-1)?.move!=null)ping();
}
get("lesson-line-start").onclick=()=>seekLesson(0);
get("lesson-line-prev").onclick=()=>seekLesson(Math.max(0,lessonStep-1));
get("lesson-line-next").onclick=()=>seekLesson(Math.min(7,lessonStep+1));
get("lesson-line-reset").onclick=()=>seekLesson(0);
get("lesson-line-exit").onclick=()=>{
  if(!lessonReturn)return;
  const frame=eyeLessonPosition(lessonIndex);lessonStep=-1;game=frame.game;selected=frame.selected;
  update();board.demonstrateEye();board.setEyeSide(true);
};
document.querySelectorAll<HTMLButtonElement>('[data-eye-lesson]').forEach(button=>{
  button.onclick=()=>{
    const index=Number(button.dataset.eyeLesson),lesson=eyeLessons[index],position=eyeLessonPosition(index);
    cancelBot();recordLoader.cancel();stop();
    if(!lessonReturn)lessonReturn={game,review,kifu,cursor,selected,status:statusText};
    if(!review)savedGame=game;
    lessonIndex=index;lessonStep=-1;
    review=true;kifu=null;cursor=0;game=position.game;selected=position.selected;
    get("eye-lesson-title").textContent=`${lesson.name} · 做活教学示例`;
    get("eye-lesson-note").textContent=lesson.note;
    get<HTMLInputElement>("eye-hints").checked=true;board.setEyes(true);
    syncMode();update();
    msg('教学示例：点击“演示关键一手”查看分眼；回到原局可继续对弈或回放。');
    get<HTMLDialogElement>("insight-dialog").close();
    get("eye-demo").focus();
  };
});
async function newGame(n:number, mode:Opponent) {
  const current = review ? savedGame : game;
  if ((current.history.length || current.board.some(Boolean)) && !(await confirmAction("开始新局？","当前对局将被清空。想留住这盘棋，可先在设置中导出棋谱。","开始新局"))) return false;
  cancelBot();
  recordLoader.cancel();
  stop();
  lessonReturn=null;lessonIndex=lessonStep=-1;
  review = false;
  kifu = null;
  cursor = 0;
  syncMode();
  opponent=mode;
  game = new Go(n);
  savedGame = game;
  selected = -1;
  update();
  persist();
  msg("新局已开始。角边有围地效率，战斗中先照顾急所。");
  if (opponent==="bot"&&!document.body.classList.contains("focus-mode")) coach.open();
  return true;
}
get("undo").onclick = () => {
  if (review) return;
  cancelBot();
  game.undo();
  if (opponent === "bot" && game.turn === 2) game.undo();
  selected = -1;
  update(true);
  persist();
  msg("已悔棋。");
};
get("pass").onclick = () => {
  if (review || (opponent === "bot" && game.turn === 2)) return;
  move(null);
};
function seek(v: number, animate = false) {
  if (!review || !kifu) return;
  const target = Math.max(0, Math.min(v, kifu.moves.length));
  while (cursor > target) {
    game.undo();
    cursor--;
  }
  while (cursor < target) {
    const move = kifu.moves[cursor];
    game.play(move.i, move.color);
    cursor++;
  }
  selected = -1;
  update(animate);
}
function flushSeek() {
  const pending = pendingSeek;
  if (!pending) return;
  cancelAnimationFrame(pending.frame);
  pendingSeek = null;
  if (kifu === pending.record) seek(pending.target);
}
async function loadRecord() {
  if (!review) return;
  stop();
  const record = records[Number(games.value)];
  await recordLoader.load(
    async (signal) => {
      const response = await fetch(
        `${import.meta.env.BASE_URL}games/${record.file}.sgf`,
        { signal },
      );
      if (!response.ok) throw Error(response.headers.get("X-Yiyigo-Offline")==="missing"?"这份棋谱尚未离线保存，请联网打开一次。":"棋谱读取失败");
      return response.text();
    },
    (parsed) => {
      kifu = parsed;
      game = gameFromKifu(parsed);
      cursor = 0;
      delete games.dataset.imported;
      get("game-meta").textContent =
        `${record.n} 路 · ${record.event} · ${parsed.root.DT?.[0] || ""} · ${parsed.root.RE?.[0] || ""}`;
      get<HTMLAnchorElement>("source").href =
        record.source;
      get("source").hidden = false;
      get("record-credit").textContent = `${record.credit}。回放采用主线。`;
      get("record-license").hidden = !record.license;
      timeline.max = String(kifu.moves.length);
      seek(0);
      msg("同样的气、势与连接，在真实对局里自然呈现。");
    },
    (error) => msg(String(error)),
  );
}
get("review-tab").onclick = () => {
  exitCourse();
  if(lessonReturn)closeLesson();
  if (review) return;
  cancelBot();
  savedGame = game;
  review = true;
  kifu = null;
  cursor = 0;
  timeline.max = timeline.value = "0";
  get("review-count").textContent = "棋谱载入中";
  update();
  syncMode();
  void loadRecord();
};
get("play-tab").onclick = () => {
  exitCourse();
  if(lessonReturn)closeLesson();
  if (!review) return;
  recordLoader.cancel();
  stop();
  review = false;
  game = savedGame;
  selected = -1;
  syncMode();
  update();
  msg("回到你的对局。");
  scheduleBot();
};
games.onchange = () => void loadRecord();
get("prev").onclick = () => {
  flushSeek();
  stop();
  seek(cursor - 1, true);
};
get("next").onclick = () => {
  flushSeek();
  stop();
  seek(cursor + 1, true);
};
timeline.oninput = () => {
  stop();
  if (!review || !kifu) return;
  pendingSeek = { frame: requestAnimationFrame(flushSeek), target: Number(timeline.value), record: kifu };
};
timeline.onchange = flushSeek;
function refreshPlayer(){
  const button=get("auto");
  const active=!!auto || coach.autoLesson || coach.guessing;
  button.setAttribute("aria-pressed",String(active));
  button.textContent=auto?"暂停回放":coach.guessing?"退出猜棋":coach.autoLesson?"暂停讲解":
    mode.value==="replay"?"自动回放":mode.value==="quiz"?"开始猜棋":"开始讲解";
  get("review-panel").toggleAttribute("data-listening",coach.autoLesson||coach.guessing);
}
function narrateMove(target:number,intro=""){
  if(!review||!kifu||lessonReturn)return;
  const record=kifu;
  recordIntro=intro;
  if (target !== cursor || intro || !coach.canNarrateRecord) seek(target,true);
  coach.playRecord(()=>{
    if(record===kifu && cursor===target && cursor<record.moves.length) playLesson(cursor+1);
  });
  recordIntro="";
}
function playLesson(from:number){
  if(!kifu)return;
  if(mode.value==="lesson")return narrateMove(from);
  const record=kifu;
  if(!stops.has(record))stops.set(record,recordStops(record));
  const points=stops.get(record)!;
  const target=[...points.keys()].find(n=>n>=from)??record.moves.length;
  const skip=Math.max(0,target-cursor-1);
  const intro=skip?`跳过 ${skip} 手。`:"";
  const actual=record.moves[target-1];
  if(mode.value!=="quiz"||actual.i===null)
    return narrateMove(target,intro+points.get(target)+"。");
  seek(target-1);
  coach.askMove(intro+`第 ${target} 手，轮到${actual.color===1?"黑":"白"}棋。你觉得棋手会下在哪里？点一个空点猜猜看。`,point=>{
    if(record!==kifu||cursor!==target-1)return;
    const result=point===null?"来看看实战。":point===actual.i?"猜中了，和实战一样。":`你选了 ${coord(point,game.n)}，看看实战有什么不同。`;
    narrateMove(target,result);
  });
}
function startReplay(){
  auto=setInterval(()=>{
    seek(cursor+1,true);
    if(kifu && cursor>=kifu.moves.length) stop();
  },900/speed);
  refreshPlayer();
}
mode.onchange=()=>{stop();if(mode.value==="replay")coach.close()};
get("speed").onclick=()=>{
  speed=speed===1?1.25:speed===1.25?1.5:speed===1.5?0.75:1;
  get("speed").textContent=speed+"×";
  get("speed").setAttribute("aria-label", "播放速度 "+speed+" 倍，点按切换");
  if(auto){clearInterval(auto);startReplay()}
};
get("auto").onclick=()=>{
  const running=auto||coach.autoLesson||coach.guessing;
  flushSeek();
  stop();
  if(running||!review||!kifu?.moves.length||lessonReturn)return;
  if(mode.value==="replay"){
    coach.close();
    if(cursor>=kifu.moves.length)seek(0);
    startReplay();
  }else playLesson(mode.value==="quiz"?(cursor===kifu.moves.length?1:cursor+1):cursor||1);
};
document.addEventListener("visibilitychange",()=>{
  if(document.hidden){
    if(review)stop();
    preview.cancel();
    cancelBot();
    coach.interrupt();
    pool.clear();
  }else if(!teacher.active){
    coach.resumeAnalysis();
    if(!review)scheduleBot(true);
  }
});
document.addEventListener('keydown', event => {
  if (coach.trial || teacher.active || !review || lessonReturn || !kifu || event.defaultPrevented || event.isComposing ||
      event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || document.querySelector('dialog[open]')) return;
  const target = event.target;
  if (target instanceof Element) {
    if (target.closest('input, select, textarea, a, [contenteditable]:not([contenteditable="false"]), .board-hits')) return;
    const button = target.closest('button');
    if (button && !['review-tab', 'prev', 'next', 'auto'].includes(button.id)) return;
  }
  const id = event.key === 'ArrowLeft' ? 'prev' : event.key === 'ArrowRight' ? 'next' : event.key === ' ' ? 'auto' : null;
  if (!id) return;
  event.preventDefault();
  if (id === 'auto' && event.repeat) return;
  get<HTMLButtonElement>(id).click();
});
get<HTMLInputElement>("import").onchange = async (event) => {
  const input = event.currentTarget as HTMLInputElement,
    file = input.files?.[0];
  input.value = "";
  if (!file || !review) return;
  stop();
  await recordLoader.load(
    async () => {
      if (file.size > 2e6) throw Error("棋谱请小于 2 MB");
      return file.text();
    },
    (parsed) => {
      kifu = parsed;
      game = gameFromKifu(parsed);
      cursor = 0;
      timeline.max = String(parsed.moves.length);
      games.dataset.imported = file.name;
      get("game-meta").textContent = file.name;
      get("source").hidden = true;
      get("record-credit").textContent = "用户导入棋谱 · 回放采用主线。";
      get("record-license").hidden = true;
      seek(0);
      msg("已导入棋谱主线。");
    },
    (error) => msg(String(error)),
  );
};
get("sound").onclick = () => {
  sound = !sound;
  stoneSound.setEnabled(sound);
  get("sound").textContent = `声音 · ${sound ? "开" : "关"}`;
  get("sound").setAttribute("aria-pressed", String(sound));
  ping();
};
get("export").onclick = () => {
  const sgf = serializeSGF(game, review ? kifu?.root : undefined);
  const url = URL.createObjectURL(
      new Blob([sgf], { type: "application/x-go-sgf" }),
    ),
    link = document.createElement("a");
  link.href = url;
  link.download = "yiyigo.sgf";
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};
try {
  const restored = restoreSavedGame(localStorage.getItem("yiyigo-v1"));
  if (restored) {
    game = restored.game;
    savedGame = game;
    opponent = restored.opponent;
  }
} catch {
  msg("旧存档无法恢复，已准备空盘。");
}
try {
  await board.init();
  update();
  scheduleBot(true);
} catch (error) {
  get("board").textContent =
    "棋盘需要浏览器开启 WebGL / 硬件加速。请换用支持 WebGL 的浏览器后重试。";
  msg(`棋盘初始化失败：${String(error)}`);
}
if (import.meta.hot)
  import.meta.hot.dispose(() => {
    cancelBot();
    recordLoader.cancel();
    stop();
    teacher.close();
    coach.close();pool.clear();
    board.destroy();
    stoneSound.destroy();
  });

setupInterface(id=>{
  preview.cancel();
  if (review) {flushSeek();stop();}
  else coach.pauseLesson();
  if (teacher.active) teacher.pauseForMarks();
  prepare(id);
});
setupMenuPickers();
get("menu-course-jump-button").addEventListener("click",()=>teacher.pauseForMarks(),true);
get("menu-games-button").addEventListener("click",stop);
get("menu-playback-mode-button").addEventListener("click",stop);
refreshPlayer();
