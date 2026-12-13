import type { Go } from "../engine";
import type { Ink } from "./guides";

const inks: Record<Ink, string> = {
  red: "红",
  blue: "蓝",
  green: "绿",
  gold: "黄",
};
const shapes = ["ABC", "123", "△", "□", "○", "×", "擦除"];
const points = () =>
  document.querySelectorAll<HTMLButtonElement>("#board .intersection");

export class BoardMarks {
  private panel = document.getElementById("mark-tools")!;
  private buttons =
    document.querySelectorAll<HTMLButtonElement>("[data-pen-toggle]");
  private color: Ink = "red";
  private shape = "ABC";
  private history: { index: number; label: string; ink: Ink }[] = [];
  private game?: Go;
  private length = 0;
  constructor(onStart: () => void) {
    for (const b of this.buttons)
      b.onclick = () => {
        const active = this.panel.hidden;
        if (active) onStart();
        this.toggle(active);
      };
    const create = (text: string, action: () => void) => {
      const b = document.createElement("button");
      b.textContent = text;
      b.onclick = action;
      this.panel.append(b);
      return b;
    };
    for (const shape of shapes) {
      const b = create(shape, () => {
        this.shape = shape;
        this.refresh();
      });
      b.dataset.shape = shape;
    }
    for (const color of Object.keys(inks) as Ink[]) {
      const b = create(inks[color], () => {
        this.color = color;
        this.refresh();
      });
      b.dataset.color = color;
    }
    create("撤销标记", () => {
      this.history.pop();
      this.refresh();
    });
    create("清空标记", () => {
      this.history = [];
      this.refresh();
    });
    create("完成", () => this.toggle(false));
  }
  private toggle(active: boolean) {
    this.panel.hidden = !active;
    for (const b of this.buttons) {
      b.setAttribute("aria-pressed", String(active));
      b.textContent = active ? "标记中" : "标记";
    }
    this.refresh();
  }
  sync(game: Go) {
    if (this.game === game && this.length === game.history.length) return;
    this.game = game;
    this.length = game.history.length;
    this.history = [];
    this.toggle(false);
  }
  private refresh() {
    for (const b of this.panel.querySelectorAll<HTMLButtonElement>(
      "button[data-shape],button[data-color]",
    )) {
      b.setAttribute(
        "aria-pressed",
        String(
          b.dataset.shape === this.shape || b.dataset.color === this.color,
        ),
      );
    }
    document.querySelectorAll<HTMLElement>("[data-drawn]").forEach((p) => {
      delete p.dataset.drawn;
      delete p.dataset.tint;
    });
    if (!this.history.length) return;
    const cells = points();
    for (const { index, label, ink } of this.history) {
      const p = cells[index];
      if (!p) continue;
      if (label) {
        p.dataset.drawn = label;
        p.dataset.tint = ink;
      } else {
        delete p.dataset.drawn;
        delete p.dataset.tint;
      }
    }
  }
  click(index: number) {
    if (this.panel.hidden) return false;
    let label = this.shape;
    if (label === "擦除") label = "";
    else if (label === "ABC" || label === "123") {
      const used = new Set(
        Array.from(points()).flatMap(({ dataset }) => [
          dataset.drawn,
          dataset.figure,
          dataset.mark,
        ]),
      );
      const letters = label === "ABC";
      let i = 0;
      do {
        label = letters ? String.fromCharCode(65 + i) : String(i + 1);
        i++;
      } while (used.has(label) && (!letters || i < 26));
      if (used.has(label)) return true;
    }
    this.history.push({ index, label, ink: this.color });
    this.refresh();
    return true;
  }
}
