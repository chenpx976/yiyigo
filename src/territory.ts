import { analyzeMove, type Go } from "./engine";
import type { Territory } from "./kata";
import { coord, restorePosition } from "./position";

export function territoryLesson(game: Go, map: Territory) {
  const { before, after } = map;
  const last = game.history.at(-1);
  const changed = new Set<number>();
  let focus = -1,
    peak = 0.16;
  if (before && last) {
    for (let i = 0; i < after.length; i++) {
      if (game.board[i] || last.board[i]) continue;
      const delta = Math.abs(after[i] - before[i]);
      if (delta > peak) {
        focus = i;
        peak = delta;
      }
    }
  }
  if (focus < 0 || !before || !last) {
    return {
      changed,
      text: "周围空点的归属还没有明显变化。先看哪些棋已经连好，哪些还需要照顾。",
    };
  }
  const sign = Math.sign(after[focus] - before[focus]);
  changed.add(focus);
  for (const i of changed) {
    for (const j of game.neighbors(i)) {
      if (
        !game.board[j] &&
        !last.board[j] &&
        (after[j] - before[j]) * sign >= Math.max(0.14, peak * 0.4)
      )
        changed.add(j);
    }
  }
  const color = sign > 0 ? "黑" : "白";
  const other = sign > 0 ? "白" : "黑";
  const average = (field: Float32Array) =>
    [...changed].reduce((sum, i) => sum + field[i], 0) / changed.size;
  const distance = (p: number, q: number) =>
    Math.abs((p % game.n) - (q % game.n)) +
    Math.abs(Math.floor(p / game.n) - Math.floor(q / game.n));
  const near = (p: number) =>
    Math.min(...[...changed].map((q) => distance(p, q)));
  const recent = game.history
    .slice(-4, -1)
    .reverse()
    .find(
      (h) =>
        h.move !== null && last.board[h.move] === h.color && near(h.move) <= 2,
    );
  const earlier =
    recent && recent.move !== null
      ? `前面${recent.color === 1 ? "黑" : "白"}棋下在 ${coord(recent.move, game.n)}，`
      : "";
  const zone = `${coord(focus, game.n)} 附近的绿圈`;
  const from = average(before) * sign,
    to = average(after) * sign;
  const intro =
    `${earlier}看 ${zone}，落子前` +
    (from <= -0.45
      ? `偏向${other}棋。`
      : from >= 0.45
        ? `偏向${color}棋。`
        : "双方都能争。");
  const actor = last.color === 1 ? "黑" : "白";
  let reason = "再看落子后，";
  if (last.move !== null) {
    const move = last.move;
    const prior = restorePosition(game);
    prior.undo();
    const a = analyzeMove(prior, move);
    const lead = `${actor}棋这手 ${coord(move, game.n)}`;
    if (a.captured.some((p) => near(p) <= 2))
      reason = lead + ` 提掉了 ${a.captured.length} 颗子，少了对方的阻挡，`;
    else if (near(move) <= 2 && a.connected > 1)
      reason = lead + " 把分开的棋连成一块，对方难从中间穿过，";
    else if (a.atari.some((p) => near(p) <= 1))
      reason = lead + " 让旁边的对手只剩一口气，对方得考虑救棋。";
    else if (near(move) <= 2 && a.rescued.length)
      reason = lead + " 救出了快被提掉的棋，边界多了一道保护。";
    else if (near(move) <= 2 && actor === color)
      reason =
        lead +
        (near(move) === 1
          ? " 紧挨绿圈，对方少了一个能落脚的点，"
          : " 靠近绿圈，给围地添了支援，");
    else if (near(move) > 3)
      reason = lead + " 下在别处，轮到对方先在这里动手。";
  }
  const count = (field: Float32Array, direction: number) =>
    [...changed].filter((i) => field[i] * direction >= 0.45).length;
  const gain = count(after, sign) - count(before, sign);
  const loss = count(before, -sign) - count(after, -sign);
  const outcome =
    gain && loss
      ? `${other}棋的范围缩小了，原先能争的地方有 ${gain} 个点更偏向${color}棋。`
      : loss
        ? `${other}棋原本占优的空点少了 ${loss} 个，双方还能争。`
        : gain
          ? `预计${color}棋能围住的空点多了 ${gain} 个。`
          : to <= -0.45
            ? `这里仍偏向${other}棋，但没原来那么稳了。`
            : from >= 0.45
              ? `${color}棋守住这里的把握更大了。`
              : `这里还没围牢，${color}棋的机会变大了。`;
  return { changed, text: intro + reason + outcome, split: intro.length };
}

export class TerritoryView {
  private board = document.getElementById("board")!;
  private open = document.getElementById("territory-open")!;
  private panel = document.getElementById("territory-panel")!;
  private dots: HTMLElement[] = [];
  private render?: (previous: boolean) => void;
  private previous = false;
  private timer?: number;
  // Only compare common empty intersections while the live board is playable.
  preview(g: Go, map: Territory, changed: Set<number>) {
    if (!map.before || !changed.size) return;
    const phase = (before: boolean) => {
      this.draw(g, before ? map.before! : map.after, changed, true);
      this.open.textContent = before ? "落子前" : "落子后";
      this.board.dataset.territory = before ? "before" : "after";
    };
    phase(true);
    this.timer = window.setTimeout(() => {
      phase(false);
      this.timer = window.setTimeout(() => this.erase(), 2800);
    }, 1500);
  }
  constructor(private show: (game: Go) => void) {
    this.open.onclick = () => this.render?.(false);
    document.getElementById("territory-swap")!.onclick = () =>
      this.render?.(!this.previous);
    document.getElementById("territory-close")!.onclick = () => this.close();
  }
  get active() {
    return !this.panel.hidden;
  }
  close() {
    if (this.previous) this.render?.(false);
    this.panel.hidden = true;
    this.board.inert = false;
    this.erase();
  }
  clear() {
    this.previous = false;
    this.render = undefined;
    this.panel.hidden = true;
    this.open.hidden = true;
    this.erase();
  }
  erase() {
    clearTimeout(this.timer);
    this.open.textContent = "地盘对比";
    this.dots.forEach((dot) => dot.remove());
    this.dots = [];
    delete this.board.dataset.territory;
  }
  draw(g: Go, values: Float32Array, changed: Set<number>, local = false) {
    this.erase();
    this.board.dataset.territory = "";
    const hits = this.board.querySelectorAll(".intersection");
    values.forEach((value, i) => {
      if (local && !changed.has(i)) return;
      if (g.board[i] || (!changed.has(i) && Math.abs(value) < 0.45)) return;
      const dot = document.createElement("span");
      dot.className = "territory-dot";
      dot.dataset.owner =
        Math.abs(value) < 0.45 ? "open" : value > 0 ? "black" : "white";
      if (changed.has(i)) {
        dot.dataset.changed = "";
        dot.style.setProperty("--tint", value > 0 ? "0 0% 6%" : "48 100% 97%");
        dot.style.setProperty(
          "--strength",
          String(Math.min(0.8, Math.abs(value) * 1.5)),
        );
      }
      dot.setAttribute("aria-hidden", "true");
      hits[i]?.append(dot);
      this.dots.push(dot);
    });
  }
  bind(g: Go, map: Territory, text: string, backend: string) {
    const { changed } = territoryLesson(g, map);
    const prior = restorePosition(g);
    prior.undo();
    this.open.hidden = false;
    const meter = document.getElementById("territory-meter")!;
    meter.hidden = !changed.size;
    if (changed.size && map.before) {
      const position = (values: Float32Array) =>
        50 -
        (50 * [...changed].reduce((sum, i) => sum + values[i], 0)) /
          changed.size;
      const bars = meter.querySelectorAll<HTMLElement>(".territory-scale i");
      bars[0].style.setProperty("--point", position(map.before) + "%");
      bars[1].style.setProperty("--point", position(map.after) + "%");
    }
    const swap = document.getElementById("territory-swap")!;
    swap.hidden = !map.before;
    this.render = (previous) => {
      const frame = previous ? prior : g;
      this.show(frame);
      this.previous = previous;
      meter.dataset.phase = previous ? "before" : "after";
      this.panel.hidden = false;
      this.board.inert = true;
      document.getElementById("territory-phase")!.textContent =
        (previous ? "落子前" : "当前局面") + " · " + backend;
      document.getElementById("territory-note")!.textContent = previous
        ? changed.size
          ? "绿圈标出同一片空点。切回落子后，看看更偏向哪一方。"
          : "看看原来的黑白方块，再对比落子后的分布。"
        : text;
      swap.textContent = previous ? "看落子后" : "看落子前";
      this.draw(frame, previous ? map.before! : map.after, changed);
      this.board.dataset.territory = previous ? "before" : "after";
    };
  }
}
