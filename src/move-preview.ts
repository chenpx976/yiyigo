import { immediateRisk, moveTerm } from "./move-guidance";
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
  const guard = el("guard-move") as HTMLInputElement;
  try {
    guard.checked = localStorage.getItem("yiyigo-guard") === "on";
  } catch {}
  guard.onchange = () => {
    cancel();
    try {
      localStorage.setItem("yiyigo-guard", guard.checked ? "on" : "off");
    } catch {
      el("pref-warning").hidden = false;
    }
  };
  const quick = el("try-first") as HTMLInputElement;
  quick.onchange = () => change(quick.checked);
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
    board
      .querySelector("[data-capture-reply]")
      ?.removeAttribute("data-capture-reply");
    delete panel.dataset.warning;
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
    quick.checked = value;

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
  function commit() {
    if (!pending || pending.game !== ctx.game()) return cancel();
    const { point } = pending;
    cancel();
    ctx.confirm(point);
  }
  el("confirm-move").onclick = commit;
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
    if (
      pending &&
      pending.point === point &&
      panel.hasAttribute("data-warning")
    ) {
      commit();
      return true;
    }
    const game = ctx.game();
    const analysis = analyzeMove(game, point);
    if (analysis.error) {
      cancel();
      ctx.warn(analysis.error);
      return true;
    }
    reset();
    const after = restorePosition(game);
    after.play(point);
    const risk = guard.checked
      ? immediateRisk(game, point, after, analysis)
      : undefined;
    const block = guard.checked && !!risk;
    if (!enabled && !block) return false;
    el("confirm-move").hidden = block;
    compare.hidden = block;
    el("preview-warning").hidden = !block;
    if (block && risk) {
      panel.dataset.warning = "";
      board
        .querySelectorAll(".intersection")
        [risk.reply].setAttribute("data-capture-reply", "");
      el("preview-warning").textContent =
        risk.message + " 仍想下，请再点一次 " + coord(point, game.n) + "。";
    }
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
    const term = moveTerm(game, point, analysis);
    const reason = explainResult(game, point, analysis, after);
    el("preview-reason").textContent =
      (term ? "「" + term + "」" : "") + reason;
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
    return true;
  }
  return {
    select,
    cancel,
    reset,
    get enabled() {
      return enabled || guard.checked;
    },
  };
}
