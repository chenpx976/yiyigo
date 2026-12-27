import { latestPair } from "./coach";
import type { Go } from "./engine";
import { coord } from "./position";
import "./layout.css";

export function setupLayout() {
  const key = "yiyigo.layout";
  const wide = matchMedia("(min-width: 700px) and (min-height: 550px)");
  const options = document.querySelectorAll<HTMLInputElement>(
    "#board-layout input",
  );
  let choice = "auto";
  try {
    choice = localStorage.getItem(key) ?? "auto";
  } catch {
    /* Private browsing can restrict storage. */
  }
  if (![...options].some((input) => input.value === choice)) choice = "auto";
  function apply() {
    const mode =
      choice === "auto" ? (wide.matches ? "full" : "minimal") : choice;
    document.documentElement.dataset.layout = mode;
    document.getElementById("layout-description")!.textContent =
      mode === "full"
        ? "当前为完整版 · 显示最近落子，宽屏并排看棋和讲解。"
        : "当前为极简版 · 优先显示棋盘，提问和复盘收在「更多」。";
  }
  for (const input of options) {
    input.checked = input.value === choice;
    input.onchange = () => {
      choice = input.value;
      apply();
      try {
        localStorage.setItem(key, choice);
      } catch {
        /* Keep the session preference. */
      }
    };
  }
  wide.addEventListener("change", apply);
  apply();
}

export function showRecentMoves(game: Go, pairOnly: boolean) {
  const row = document.getElementById("recent-moves")!;
  const count = game.history.length;
  row.textContent = count ? "第 " + count + " 手" : game.n + " 路 · 等待首手";
  const moves = pairOnly
    ? latestPair(game).map((i) => game.history[i])
    : game.history.slice(-4);
  for (const { color, move } of moves) {
    const item = document.createElement("span");
    item.dataset.color = String(color);
    item.textContent = move === null ? "停" : coord(move, game.n);
    item.setAttribute(
      "aria-label",
      (color === 1 ? "黑棋" : "白棋") + item.textContent,
    );
    row.append(item);
  }
}
