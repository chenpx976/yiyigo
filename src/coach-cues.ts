import { moveTerms } from "./move-guidance";
import type { Presentation } from "./coach-playback";
import { indexOfPoint } from "./lessons/course";

type Cue = { mark: HTMLElement; links: HTMLButtonElement[] };

export class CoachCues {
  private points = new Map<number, Cue>();
  private note = document.getElementById("coach-note")!;
  private play = document.getElementById("coach-guide")!;
  private board = document.getElementById("board")!;
  view?: Presentation;
  interrupt?: () => void;
  private offsets = new Map<number, { cue: Cue; link: HTMLButtonElement }>();
  private motion = matchMedia("(prefers-reduced-motion: reduce)");
  reveal?: (link: HTMLElement) => void;

  constructor() {
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) this.interrupt?.();
    });
    new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) this.interrupt?.();
    }).observe(this.board);
  }

  highlight(index?: number) {
    const ref = this.offsets.get(index ?? -1);
    this.focus(ref?.cue);
    if (ref) {
      this.reveal?.(ref.link);
      // A newly rendered page is measured in the note mutation observer.
      queueMicrotask(() => {
        if (ref.link.isConnected) this.reveal?.(ref.link);
      });
    }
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

  clear() {
    this.view = undefined;
    this.offsets.clear();
    this.play.hidden = true;
    for (const cue of this.points.values()) cue.mark.remove();
    this.points.clear();
    this.note.replaceChildren();
  }

  show(view: Presentation) {
    this.clear();
    this.view = view;
    const { game, suggestion, text } = view;
    // The scored candidates have their own lifecycle, independent of
    // spoken coordinates and preview positions.
    let offset = 0;
    const hits = this.board.querySelectorAll(".intersection");
    const content = document.createDocumentFragment();
    let line: DocumentFragment | HTMLElement = content;
    for (const key of text.split(
      /(\b[A-HJ-T](?:1[0-9]|[1-9])\b|「[^」\n]+」)/g,
    )) {
      const start = offset;
      offset += key.length;
      const term = key.slice(1, -1);
      if (key.startsWith("「") && Object.hasOwn(moveTerms, term)) {
        const button = document.createElement("button");
        button.type = "button";
        button.className = "move-term";
        button.textContent = key;
        button.setAttribute("aria-label", "解释术语" + term);
        button.onclick = () => {
          this.interrupt?.();
          const dialog = document.getElementById(
            "term-dialog",
          ) as HTMLDialogElement;
          dialog.querySelector("h2")!.textContent = term;
          dialog.querySelector("p")!.textContent = moveTerms[term];
          dialog.showModal();
        };
        line.append(button);
        continue;
      }
      if (!/^[A-HJ-T]\d{1,2}$/.test(key)) {
        if (
          view.prompt &&
          key.includes("\n") &&
          offset > text.lastIndexOf("\n")
        ) {
          const split = key.lastIndexOf("\n");
          line.append(key.slice(0, split));
          line = document.createElement("span");
          line.className = "prompt";
          content.append(line);
          line.append(key.slice(split + 1));
        } else line.append(key);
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
      const target = suggestion?.moves[0] === i;
      const kind =
        stone === 1
          ? "black"
          : stone === 2
            ? "white"
            : target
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
        const selected = cue.mark.classList.contains("focused");
        this.interrupt?.();
        this.focus(selected ? undefined : this.points.get(i));
      };
      this.offsets.set(start, { cue, link });
      cue.links.push(link);
      line.append(link);
    }
    this.note.append(content);
    this.play.hidden = !this.points.size;
    if (!this.motion.matches && this.points.size && !document.hidden)
      this.points.values().next().value?.mark.classList.add("intro");
  }
}
