import type { Go } from "./engine";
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
  const outcome =
    average(after) * sign >= 0.45
      ? `更可能被${color}棋围住`
      : average(before) * sign <= -0.45
        ? `${other}棋没那么容易守住了`
        : `还在争夺，${color}棋的机会变大了`;
  const place = coord(focus, game.n);
  const zone =
    changed.size === 1
      ? `${place} 这个空点`
      : `${place} 附近这 ${changed.size} 个空点`;
  return { changed, text: `看 ${zone}，${outcome}。` };
}

export class TerritoryView {
  private board = document.getElementById("board")!;
  private open = document.getElementById("territory-open")!;
  private panel = document.getElementById("territory-panel")!;
  private dots: HTMLElement[] = [];
  private render?: (previous: boolean) => void;
  private previous = false;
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
    this.dots.forEach((dot) => dot.remove());
    this.dots = [];
    delete this.board.dataset.territory;
  }
  draw(g: Go, values: Float32Array, changed: Set<number>) {
    this.erase();
    this.board.dataset.territory = "";
    const hits = this.board.querySelectorAll(".intersection");
    values.forEach((value, i) => {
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
    };
  }
}
