import type { Go } from "./engine";
import { indexOfPoint } from "./lessons/course";

type Cue = { mark: HTMLElement; links: HTMLButtonElement[] };

export class CoachCues {
  private points = new Map<number, Cue>();
  private note = document.getElementById("coach-note")!;
  private play = document.getElementById("coach-guide")!;
  private board = document.getElementById("board")!;
  private timer?: number;
  private motion = matchMedia("(prefers-reduced-motion: reduce)");
  reveal?: (link: HTMLElement) => void;

  constructor() {
    this.play.onclick = () => {
      if (this.timer) return this.stop();
      const sequence = [...this.points.values()];
      const next = () => {
        const cue = sequence.shift();
        if (!cue || document.hidden || !cue.mark.isConnected)
          return this.stop();
        this.focus(cue);
        this.reveal?.(cue.links[0]);
        this.timer = window.setTimeout(next, 1200);
      };
      this.play.textContent = "停止";
      next();
    };
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) this.stop();
    });
    new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) this.stop();
    }).observe(this.board);
  }

  private focus(active?: Cue) {
    for (const cue of this.points.values()) {
      cue.mark.classList.remove("intro");
      cue.mark.classList.toggle("focused", cue === active);
      cue.mark.classList.toggle("muted", !!active && cue !== active);
      for (const link of cue.links)
        link.setAttribute("aria-pressed", String(cue === active));
    }
  }

  stop() {
    clearTimeout(this.timer);
    this.timer = undefined;
    this.play.textContent = "演示";
    this.focus();
  }

  clear() {
    this.stop();
    this.play.hidden = true;
    for (const cue of this.points.values()) cue.mark.remove();
    this.points.clear();
    this.note.replaceChildren();
  }

  show(text: string, game: Go, recommended?: number | null) {
    this.clear();
    const hits = this.board.querySelectorAll(".intersection");
    const content = document.createDocumentFragment();
    for (const key of text.split(/\b([A-HJ-T](?:1[0-9]|[1-9]))\b/g)) {
      if (!/^[A-HJ-T]\d{1,2}$/.test(key)) {
        content.append(key);
        continue;
      }
      let i: number;
      try {
        i = indexOfPoint(key, game.n);
      } catch {
        content.append(key);
        continue;
      }
      const stone = game.board[i];
      const kind =
        stone === 1
          ? "black"
          : stone === 2
            ? "white"
            : i === recommended
              ? "target"
              : game.history.at(-1)?.board[i]
                ? "removed"
                : "empty";
      const label = {
        black: "黑棋",
        white: "白棋",
        target: "建议落点",
        removed: "刚被提走",
        empty: "空点",
      }[kind];
      let cue = this.points.get(i);
      if (!cue) {
        const mark = document.createElement("span");
        mark.className = "coach-mark";
        mark.dataset.kind = kind;
        mark.dataset.key = key;
        mark.setAttribute("aria-hidden", "true");
        hits[i]?.append(mark);
        cue = { mark, links: [] };
        this.points.set(i, cue);
      }
      const link = document.createElement("button");
      link.type = "button";
      link.textContent = key;
      link.dataset.kind = kind;
      link.setAttribute("aria-label", "定位" + label + " " + key);
      link.setAttribute("aria-pressed", "false");
      link.onclick = () => {
        const selected = !this.timer && cue.mark.classList.contains("focused");
        this.stop();
        if (!selected) this.focus(cue);
      };
      cue.links.push(link);
      content.append(link);
    }
    this.note.append(content);
    this.play.hidden = !this.points.size;
    if (!this.motion.matches && this.points.size && !document.hidden)
      this.points.values().next().value?.mark.classList.add("intro");
  }
}
