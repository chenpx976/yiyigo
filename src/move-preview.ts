import { analyzeMove, type Go } from "./engine";
import { coord, restorePosition } from "./position";
import { explainResult, side } from "./coach";
import "./move-preview.css";

const el = (id: string) => document.getElementById(id)!;

// Only confirmation enters the game's normal play path. The comparison board
// is disposable and never becomes the base for another tap.
export function setupMovePreview(ctx: {
  game: () => Go;
  render: (game: Go, selected: number) => void;
  confirm: (point: number) => void;
  score: (point: number) => number | undefined;
  warn: (message: string) => void;
}) {
  const panel = el("move-preview");
  const mode = el("move-mode");
  const board = el("board");
  const radios =
    document.querySelectorAll<HTMLInputElement>('[name="placement"]');
  let enabled = false;
  try {
    enabled = localStorage.getItem("yiyigo-placement") === "preview";
  } catch {
    /* Optional preference. */
  }
  let pending:
    | { game: Go; point: number; after: Go; hit: HTMLElement }
    | undefined;
  function reset() {
    if (!pending) return;
    pending.hit.removeAttribute("data-ghost");
    board.removeAttribute("data-comparing");
    panel.hidden = true;
    pending = undefined;
  }
  function cancel() {
    if (!pending) return;
    reset();
    ctx.render(ctx.game(), -1);
  }
  function setMode(value: boolean) {
    cancel();
    enabled = value;

    mode.setAttribute("aria-pressed", String(value));
    mode.title = value ? "点按改为直接落子" : "点按改为预览后落子";
    for (const radio of radios)
      radio.checked = radio.value === (value ? "preview" : "direct");
  }
  function change(value: boolean) {
    setMode(value);
    try {
      localStorage.setItem("yiyigo-placement", value ? "preview" : "direct");
    } catch {
      el("pref-warning").hidden = false;
    }
  }
  setMode(enabled);
  mode.onclick = () => change(!enabled);
  for (const radio of radios)
    radio.onchange = () => change(radio.value === "preview");
  el("cancel-move").onclick = cancel;
  el("confirm-move").onclick = () => {
    if (!pending || pending.game !== ctx.game()) return cancel();
    const { point } = pending;
    cancel();
    ctx.confirm(point);
  };
  const compare = el("compare-move");
  function describe(after: boolean) {
    compare.textContent = after ? "落子前" : "查看变化";
    compare.setAttribute("aria-pressed", String(after));
    el("preview-step").textContent = after
      ? "正在试演落子后的局面，尚未写入棋谱。"
      : "点「查看变化」可以对比落子前后的棋形。";
  }
  compare.onclick = () => {
    if (!pending) return;
    const after = board.toggleAttribute("data-comparing");
    describe(after);
    ctx.render(after ? pending.after : pending.game, pending.point);
  };
  document.addEventListener("keydown", (e) => {
    if (
      e.key === "Escape" &&
      pending &&
      !document.querySelector("dialog[open]")
    )
      cancel();
  });
  function select(point: number) {
    const game = ctx.game();
    const analysis = analyzeMove(game, point);
    if (analysis.error) {
      cancel();
      ctx.warn(analysis.error);
      return;
    }
    reset();
    const after = restorePosition(game);
    after.play(point);
    const hit = board.querySelectorAll<HTMLElement>(".intersection")[point];
    pending = { game, point, after, hit };
    ctx.render(game, point);
    hit.dataset.ghost = String(game.turn);
    const score = ctx.score(point);
    el("preview-title").textContent =
      side(game.turn) + " " + coord(point, game.n) + " · 未落子";
    el("preview-stats").textContent =
      (score === undefined ? "" : score + " 分 · ") +
      analysis.liberties +
      " 口气";
    let reason = explainResult(game, point, analysis, after);
    // A quiet move elsewhere can leave a previously threatened chain exposed.
    const last = game.history.at(-1)?.move;
    if (last != null)
      for (const adjacent of game.neighbors(last)) {
        if (game.board[adjacent] !== game.turn) continue;
        const group = after.group(adjacent);
        if (
          group.stones.has(point) ||
          group.liberties.size !== 1 ||
          game.group(adjacent).liberties.size !== 1
        )
          continue;
        const liberty = [...group.liberties][0];
        if (analyzeMove(after, liberty).captured.includes(adjacent)) {
          reason =
            "注意，" +
            coord(adjacent, game.n) +
            " 仍只剩一口气，对方下 " +
            coord(liberty, game.n) +
            " 就能提掉这块棋。" +
            reason;
          break;
        }
      }
    el("preview-reason").textContent = reason;
    el("preview-group").textContent = analysis.ownSize + " 子";
    el("preview-taken").textContent = analysis.captured.length + " 子";
    el("preview-atari").textContent = analysis.atari.length + " 子";
    describe(false);
    const compact =
      el("coach").hidden || document.body.classList.contains("focus-mode");
    const host = compact
      ? document.querySelector(".control-dock")!
      : el("coach");
    if (panel.parentElement !== host) host.append(panel);
    panel.hidden = false;
  }
  return {
    select,
    cancel,
    reset,
    get enabled() {
      return enabled;
    },
  };
}
