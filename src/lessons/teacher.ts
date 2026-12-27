import { confirmAction } from "../confirm-action";
import { successFrames } from "./success";
import { mistakeFrames, type ReviewFrame } from "./mistakes";
import { guides, demoPosition } from "./guides";
import { Go, type Kifu, gameFromKifu } from "../engine";
import { coord, groups, restorePosition } from "../position";
import {
  course,
  chapters,
  topics,
  order,
  readingLine,
  describeMove,
  indexOfPoint,
  playKey,
  position,
  tokens,
} from "./course";
import type { Problem } from "./schema";
import "./teacher.css";

const byId = (id: string) => document.getElementById(id)!;
const list = byId("course-list") as HTMLDialogElement;
const search = byId("course-search") as HTMLInputElement;
const pad = (i: number) => String(i).padStart(2, "0");
const storageKey = "yiyigo-teaching-v1";
type Progress = {
  intros?: Record<number, number>;
  version?: number;
  current: number;
  delay?: number;
  advanceFrom?: string;
  solution?: { problem: string; answer: string; index: number };
  steps: Record<number, number>;
  results: Record<string, "guided" | "solo" | "retry">;
  matches: Record<number, (number | null)[]>;
  manual?: Record<number, boolean>;
};
type Stage =
  | { kind: "problem"; problem: Problem; initial: Go; readingIndex?: number }
  | { kind: "match" }
  | { kind: "guess"; record: Kifu; cursor: number; initial: Go };
type Feedback = "ready" | "retry" | "success" | "explore";
const serial = (id: number) => pad(order.indexOf(id) + 1);
function migrate(data: Progress) {
  if (data.version === 2) return data;
  const relocate = (id: number, step: number) => {
    if (id === 8 && step > 0) return step === 4 ? [11, 2] : [33, step - 1];
    if (id === 9 && step === 4) return [34, 0];
    if (id === 11 && step >= 2) return [35, step - 1];
    if (id === 30 && step >= 4) return [38, step - 4];
    return [id, step];
  };
  const key = (k: string) => {
    const [id, step] = k.split(".").map(Number);
    return relocate(id, step).join(".");
  };
  const steps: Record<number, number> = {};
  for (const [id, step] of Object.entries(data.steps)) {
    const [lesson, i] = relocate(Number(id), step);
    steps[lesson] = i;
  }
  const [current, step] = relocate(data.current, data.steps[data.current] ?? 0);
  steps[current] = step;
  return {
    ...data,
    version: 2,
    current,
    steps,
    advanceFrom: data.advanceFrom ? key(data.advanceFrom) : undefined,
    results: Object.fromEntries(
      Object.entries(data.results).map(([k, v]) => [key(k), v]),
    ),
  };
}
function load(): Progress {
  const empty: Progress = {
    version: 2,
    current: order[0],
    steps: {},
    results: {},
    matches: {},
  };
  try {
    const data = JSON.parse(localStorage.getItem(storageKey) ?? "null");
    if (
      data &&
      Number.isInteger(data.current) &&
      course[data.current - 1] &&
      ["steps", "results", "matches"].every(
        (k) => data[k] && typeof data[k] === "object",
      )
    ) {
      if (!data.intros || typeof data.intros !== "object") delete data.intros;
      return migrate(data);
    }
  } catch {
    /* Storage can be disabled. */
  }
  return empty;
}

function button(
  container: string,
  label: string,
  click: () => void,
  style = "",
) {
  const b = document.createElement("button");
  b.type = "button";
  b.textContent = label;
  b.className = style;
  b.onclick = click;
  byId(container).append(b);
  return b;
}
function keyOf(i: number | null, n: number) {
  return i === null ? "pass" : coord(i, n);
}
function labelOf(key: string) {
  return key === "pass" ? "停一手" : key;
}

export class Teacher {
  active = false;
  private progress = load();
  private timer?: number;
  private jump = byId("course-jump") as HTMLSelectElement;
  private delay = byId("course-delay") as HTMLSelectElement;
  private pause = byId("course-pause");
  private stage!: Stage;
  private game = new Go();
  private feedback: Feedback = "ready";
  private note = "";
  private hint = 0;
  private demoIndex?: number;
  private review?: { frames: ReviewFrame[]; index: number; done?: boolean };
  private reviewTimer?: number;
  private solutionAnswer = "";
  private pinned = -1;
  private worker?: Worker;
  private manual = false;

  private preview?: number;
  private dead = new Set<number>();
  private assisted = false;
  private get lesson() {
    return course[this.progress.current - 1];
  }
  private get step() {
    return this.progress.steps[this.lesson.id] ?? 0;
  }
  private count(id: number) {
    const item = course[id - 1];
    return item.problems.length + Number(item.match);
  }
  private get key() {
    return this.lesson.id + "." + this.step;
  }
  private completed(id: number) {
    return Array.from(
      { length: this.count(id) },
      (_, i) => this.progress.results[id + "." + i],
    ).every((r) => r === "guided" || r === "solo");
  }
  constructor(
    private draw: (
      game: Go,
      pin: number,
      animate: boolean,
      quiet: boolean,
    ) => void,
    leave: () => void,
    private ping: () => void,
  ) {
    byId("guide-toggle").onclick = () => {
      this.frame(0);
    };
    byId("catalog").onclick = () => this.catalog();
    byId("leave-course").onclick = leave;
    search.oninput = () => this.populate();
    byId("by-stage").onclick = () => this.showTopics(false);
    byId("by-topic").onclick = () => this.showTopics(true);
    this.jump.onchange = () =>
      this.open(this.lesson.id, Number(this.jump.value), false);
    this.delay.value = String(this.progress.delay ?? 1);
    this.delay.onchange = () => {
      this.progress.delay = Number(this.delay.value);
      this.save();
      this.scheduleAdvance();
    };
    this.pause.onclick = () => this.stopAdvance();
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) {
        this.stopAdvance();
        this.pauseReview();
      }
    });
  }
  pauseForMarks() {
    this.pauseReview();
    this.stopAdvance();
  }
  private stopAdvance() {
    window.clearInterval(this.timer);
    this.timer = undefined;
    this.pause.hidden = true;
  }
  private scheduleAdvance() {
    this.stopAdvance();
    let left = Number(this.delay.value);
    if (
      !left ||
      !this.active ||
      this.stage.kind !== "problem" ||
      this.feedback !== "success" ||
      !this.review?.done ||
      this.preview !== undefined ||
      document.hidden ||
      list.open ||
      (this.lesson.id === order.at(-1) &&
        this.step + 1 === this.count(this.lesson.id))
    )
      return;
    this.pause.hidden = false;
    const countdown = () => {
      this.pause.textContent = "暂停 · " + left + " 秒";
    };
    countdown();
    this.timer = window.setInterval(() => {
      if (document.querySelector("dialog.menu-picker[open], #settings-dialog[open]")) return;
      if (document.hidden || list.open) {
        this.stopAdvance();
        return;
      }
      if (--left > 0) {
        countdown();
        return;
      }
      this.stopAdvance();
      this.next();
    }, 1000);
  }
  resume() {
    if (
      this.progress.advanceFrom === this.key &&
      !(
        this.lesson.id === order.at(-1) &&
        this.step + 1 === this.count(this.lesson.id)
      )
    ) {
      this.next();
    } else {
      const saved = this.progress.solution;
      this.open();
      if (
        saved?.problem === this.key &&
        this.stage.kind === "problem" &&
        Object.hasOwn(this.stage.problem.answers, saved.answer)
      ) {
        this.assisted = this.progress.results[this.key] === "guided";
        this.answer(saved.answer, saved.index);
      }
    }
  }
  private stepPicker() {
    const l = this.lesson;
    this.jump.replaceChildren();
    for (let i = 0; i < this.count(l.id); i++) {
      const result = this.progress.results[l.id + "." + i];
      const state =
        result === "solo"
          ? "已完成"
          : result === "guided"
            ? "跟做过"
            : result === "retry"
              ? "待复习"
              : "未完成";
      const title =
        l.id === 38
          ? i === readingLine.length
            ? "判断胜负"
            : "摆谱 " + (i + 1)
          : i < l.problems.length
            ? "第 " + (i + 1) + " 题"
            : "整局挑战";
      this.jump.add(new Option(title + " · " + state, String(i)));
    }
    this.jump.value = String(this.step);
  }
  private save() {
    try {
      localStorage.setItem(storageKey, JSON.stringify(this.progress));
      byId("course-warning").textContent = "";
    } catch {
      byId("course-warning").textContent = "本次进度仅在当前页面保留。";
    }
  }
  private showTopics(enabled: boolean) {
    byId("by-stage").setAttribute("aria-pressed", String(!enabled));
    byId("by-topic").setAttribute("aria-pressed", String(enabled));
    this.populate();
  }
  private populate() {
    const byTopic = byId("by-topic").getAttribute("aria-pressed") === "true";
    const parent = byId("lessons");
    parent.replaceChildren();
    const term = search.value.trim().toLowerCase();
    parent.scrollTop = 0;
    if (byTopic) {
      for (const group of topics) {
        const matches = group.entries.filter(([name, id]) =>
          (name + group.title + course[id - 1].title)
            .toLowerCase()
            .includes(term),
        );
        if (!matches.length) continue;
        const heading = document.createElement("h3");
        heading.textContent = group.title;
        parent.append(heading);
        for (const [name, id, num] of matches) {
          const card = button(
            "lessons",
            name,
            () => {
              list.close();
              this.open(id, num - 1, false);
            },
            id === this.lesson.id && this.step === num - 1 ? "current" : "",
          );
          const info = document.createElement("small");
          info.textContent = "第 " + serial(id) + " 课 · 第 " + num + " 题";
          card.append(info);
        }
      }
    } else
      for (const part of chapters) {
        const items = part.ids
          .map((id) => course[id - 1])
          .filter((l) =>
            [
              serial(l.id),
              l.title,
              part.title,
              ...l.problems.flatMap((p) => [
                p.ask,
                p.hint,
                ...Object.values(p.answers),
              ]),
            ]
              .join(" ")
              .toLowerCase()
              .includes(term),
          );
        if (!items.length) continue;
        const title = document.createElement("h3");
        title.textContent = part.title;
        parent.append(title);
        for (const item of items) {
          const id = item.id,
            step = this.progress.steps[id];
          const result = Array.from(
            { length: this.count(id) },
            (_, i) => this.progress.results[id + "." + i],
          );
          const retry = result.indexOf("retry");
          const status = this.completed(id)
            ? result.includes("guided")
              ? "跟做过"
              : "已完成"
            : retry >= 0
              ? "待复习"
              : step != null
                ? "继续"
                : "";
          const b = button(
            "lessons",
            "",
            () => {
              list.close();
              this.open(id, retry >= 0 ? retry : this.completed(id) ? 0 : step);
            },
            id === this.lesson.id ? "current" : "",
          );
          b.dataset.lesson = String(id);
          const tag = document.createElement("small");
          const finished = result.filter(
            (r) => r === "solo" || r === "guided",
          ).length;
          tag.textContent =
            (status || item.n + " 路") + " · " + finished + "/" + result.length;
          const name = document.createElement("strong");
          name.textContent = item.title;
          const number = document.createElement("span");
          number.textContent = serial(id);
          tag.prepend(number);
          const meter = document.createElement("progress");
          meter.max = result.length;
          meter.value = finished;
          meter.setAttribute("aria-label", "已完成题数");
          b.append(tag, name, meter);
        }
      }
    if (!parent.childElementCount) {
      const empty = document.createElement("p");
      empty.textContent = "没有找到课程，试试「气」或「收官」。";
      parent.append(empty);
    }
  }
  private catalog() {
    this.pauseReview();
    this.stopAdvance();
    search.value = "";
    this.showTopics(false);
    list.showModal();
    list.querySelector(".current")?.scrollIntoView({ block: "nearest" });
  }
  private cancel() {
    this.clearReviewTimer();
    this.review = undefined;
    this.stopAdvance();
    this.worker?.terminate();
    this.worker = undefined;
  }
  close() {
    this.cancel();
    this.active = false;
    list.close();
    byId("teacher").hidden = true;
    document.body.classList.remove("learning");
    this.zoom(false);
    this.highlight(-1);
  }
  private begin(stage: Stage, game: Go, frame?: number) {
    this.zoom(false);
    this.cancel();
    this.stage = stage;
    this.game = game;
    this.active = true;
    this.feedback = "ready";
    this.demoIndex = frame;
    this.hint = 0;
    this.pinned = -1;

    this.note = "";
    this.preview = undefined;
    this.dead.clear();
    this.manual =
      stage.kind === "match" && this.progress.manual?.[this.lesson.id] === true;
    document.body.classList.add("learning");
    byId("teacher").hidden = false;
    this.render();
  }
  open(
    id = this.progress.current,
    step = this.progress.steps[id] ?? 0,
    intro?: boolean,
  ) {
    delete this.progress.advanceFrom;
    delete this.progress.solution;
    this.progress.current = id;
    const entry = this.lesson;
    if (!Number.isInteger(step) || step < 0 || step >= this.count(id)) step = 0;
    this.progress.steps[id] = step;
    this.assisted = false;
    if (entry.match && step === entry.problems.length) {
      const g = new Go(entry.n);
      const moves = this.progress.matches[id];
      if (Array.isArray(moves))
        for (const move of moves) {
          if (g.play(move)) break;
        }
      this.begin({ kind: "match" }, g);
      this.bot();
    } else {
      const intros = (this.progress.intros ??= {});
      const index =
        intro === false
          ? -1
          : intro === true
            ? 0
            : (intros[id] ?? (step === 0 ? 0 : -1));
      const frame =
        Number.isInteger(index) && guides[id].steps[index] ? index : undefined;
      intros[id] = frame ?? -1;
      const readingIndex = id === 38 ? step : -1;
      const problem = entry.problems[step];
      const initial = position(entry.n, problem);
      this.begin(
        {
          kind: "problem",
          problem,
          initial,
          readingIndex: readingIndex >= 0 ? readingIndex : undefined,
        },
        restorePosition(initial),
        frame,
      );
    }
    this.save();
  }
  guess(record: Kifu, cursor: number) {
    const initial = gameFromKifu(record);
    for (const m of record.moves.slice(0, cursor)) initial.play(m.i, m.color);
    this.begin(
      { kind: "guess", record, cursor, initial },
      restorePosition(initial),
    );
  }
  private retry() {
    const stage = this.stage;
    if (stage.kind === "match") return;
    if (stage.kind === "problem") {
      delete this.progress.advanceFrom;
      delete this.progress.solution;
      this.save();
    }
    this.begin(stage, restorePosition(stage.initial));
  }
  private zoom(enlarge: boolean) {
    const wrap = byId("board").parentElement!;
    wrap.classList.toggle("magnified", enlarge);
    wrap.scrollLeft = (wrap.scrollWidth - wrap.clientWidth) / 2;
    wrap.scrollTop = (wrap.scrollHeight - wrap.clientHeight) / 2;
  }
  private frame(index: number) {
    this.stopAdvance();
    const id = this.lesson.id;
    delete this.progress.advanceFrom;
    const animate =
      this.demoIndex !== undefined && index === this.demoIndex + 1;
    this.demoIndex = guides[id].steps[index] ? index : undefined;
    (this.progress.intros ??= {})[id] = this.demoIndex ?? -1;
    this.save();
    this.render(animate && this.demoIndex !== undefined);
  }
  private renderDemo(index: number, animate: boolean) {
    const steps = guides[this.lesson.id].steps;
    const guide = steps[index];
    const last = index === steps.length - 1;
    const shown = demoPosition(this.lesson, index);
    this.jump.add(new Option("逐步讲解", "-1"), 0);
    this.jump.value = "-1";
    byId("course-step").textContent =
      shown.n + " 路 · 演示 " + (index + 1) + " / " + steps.length;
    byId("teacher").querySelector("i")!.style.width =
      (100 * (index + 1)) / steps.length + "%";
    byId("guide-text").textContent = guide.text;
    byId("feedback").textContent = "";
    button("course-actions", "上一步", () => this.frame(index - 1)).disabled =
      index === 0;
    button(
      "course-actions",
      last ? "换图练习" : "下一步",
      () => this.frame(index + 1),
      "gold",
    );
    if (!last)
      button("course-foot", "直接练习", () => this.frame(steps.length));
    if (index > 0) button("course-foot", "重看演示", () => this.frame(0));
    this.draw(shown, -1, animate, true);
    this.highlight(-1);
    this.paintMarks(shown, guide.marks);
  }
  private paintMarks(shown: Go, marks: ReviewFrame["marks"]) {
    const points = byId("board").querySelectorAll<HTMLElement>(".intersection");
    for (const [color, line] of Object.entries(marks)) {
      for (const token of tokens(line)) {
        const [key, label] = token.split(":");
        const point = points[indexOfPoint(key, shown.n)];
        point.dataset.figure = label;
        point.dataset.tone = color;
        point.setAttribute("aria-description", "图解 " + label);
      }
    }
  }
  private annotate(shown: Go) {
    if (
      this.stage.kind !== "problem" ||
      ![27, 28, 29, 38].includes(this.lesson.id) ||
      shown.n !== 9
    )
      return;
    const points =
      byId("board").querySelectorAll<HTMLButtonElement>(".intersection");
    shown.history.forEach((h, j) => {
      if (h.move === null || !shown.board[h.move]) return;
      const node = points[h.move];
      node.dataset.mark = String(j + 1);
      node.dataset.ink = h.color === 1 ? "light" : "dark";
    });
    if (this.lesson.id === 29 && shown.history.length === 18) {
      for (const [key, mark] of [
        ["H5", "△"],
        ["H6", "A"],
        ["G6", "B"],
      ]) {
        const point = points[indexOfPoint(key, 9)];
        point.dataset.mark = mark;
        if (mark !== "△") point.dataset.ink = "candidate";
      }
    }
  }
  private highlight(i: number) {
    const board = byId("board");
    board.querySelectorAll<HTMLElement>("[data-figure]").forEach((p) => {
      delete p.dataset.figure;
      delete p.dataset.tone;
      p.removeAttribute("aria-description");
    });
    board.querySelectorAll<HTMLElement>("[data-mark]").forEach((e) => {
      delete e.dataset.mark;
      delete e.dataset.ink;
    });
    board
      .querySelectorAll(".suggested,.removed")
      .forEach((e) => e.classList.remove("suggested", "removed"));
    const points = board.querySelectorAll(".intersection");
    points[i]?.classList.add("suggested");
    if (this.active && this.preview === undefined)
      for (const p of this.dead) points[p]?.classList.add("removed");
  }
  private record(success: boolean) {
    if (this.stage.kind === "guess") return;
    if (this.progress.results[this.key] !== "solo") {
      this.progress.results[this.key] = success
        ? this.assisted
          ? "guided"
          : "solo"
        : "retry";
    }
    this.save();
  }
  private giveHint() {
    if (this.stage.kind !== "problem") return;
    this.assisted = true;
    this.record(false);
    const p = this.stage.problem;
    this.hint++;
    this.note =
      this.hint === 1
        ? p.hint
        : "试试 " +
          labelOf(Object.keys(p.answers)[0]) +
          "。完成后换一题独立试试。";
    this.render();
  }
  activate(i: number | null) {
    if (this.demoIndex !== undefined) return;
    const stage = this.stage,
      g = this.game;
    if (stage.kind === "match") {
      if (this.preview !== undefined) return;
      if (g.ended) {
        if (i !== null && g.board[i]) {
          const remove = !this.dead.has(i);
          for (const s of g.group(i).stones)
            if (remove) this.dead.add(s);
            else this.dead.delete(s);
          this.render();
        }
        return;
      }
      if (this.worker) return;
    }
    if (this.feedback === "success" || this.feedback === "retry") return;
    if (
      i !== null &&
      g.board[i] &&
      (stage.kind !== "problem" || stage.problem.kind !== "point")
    ) {
      this.pinned = i;
      this.note =
        coord(i, g.n) + " 这块棋有 " + g.group(i).liberties.size + " 口气。";
      this.render();
      return;
    }
    if (stage.kind === "match") {
      this.matchMove(i);
      return;
    }
    if (stage.kind === "problem" && stage.problem.choices) return;
    const key = keyOf(i, g.n);
    if (stage.kind === "problem" && this.feedback === "ready") {
      this.answer(key);
      return;
    }
    const error = g.play(i);
    if (error) {
      this.note = error;
      this.render();
      return;
    }
    this.pinned = -1;
    this.feedback = "explore";
    this.note = describeMove(g);
    if (stage.kind === "guess" && g.history.length === stage.cursor + 1) {
      this.note +=
        stage.record.moves[stage.cursor].i === i
          ? "和实战相同。"
          : "可以继续试下，再比较实战。";
    }
    this.render(true);
  }
  private answer(key: string, resumeAt = 0) {
    if (this.stage.kind !== "problem" || this.feedback !== "ready") return;
    const p = this.stage.problem;
    const correct = Object.hasOwn(p.answers, key);
    const isPlay = !p.choices && p.kind !== "point";
    const error = isPlay ? playKey(this.game, key) : null;
    this.pinned = -1;
    if (!correct || (error && p.kind !== "illegal")) {
      this.assisted = true;
      this.record(false);
      this.feedback = "retry";
      this.review = {
        frames: mistakeFrames(
          this.stage.initial,
          this.game,
          p,
          key,
          this.lesson.id,
          this.step,
          error,
        ),
        index: 0,
      };
      this.showReview(0, true);
      return;
    }
    this.feedback = "success";
    const frames = successFrames(this.game, p, key, this.lesson.id, this.step);
    this.review = { frames, index: 0 };
    this.solutionAnswer = key;
    this.record(true);
    this.showReview(
      Number.isInteger(resumeAt) && frames[resumeAt] ? resumeAt : 0,
      true,
    );
  }
  private finishSolution() {
    if (!this.review) return;
    this.review.done = true;
    delete this.progress.solution;
    this.progress.advanceFrom = this.key;
    this.save();
    this.render();
    this.scheduleAdvance();
  }
  private clearReviewTimer() {
    window.clearTimeout(this.reviewTimer);
    this.reviewTimer = undefined;
  }
  private pauseReview() {
    if (this.reviewTimer === undefined) return;
    this.clearReviewTimer();
    this.render();
  }
  private showReview(index: number, auto: boolean) {
    const review = this.review;
    if (!review) return;
    this.clearReviewTimer();
    this.stopAdvance();
    review.done = false;
    if (this.feedback === "success" && this.stage.kind === "problem") {
      const answer = this.solutionAnswer;
      this.progress.solution = { problem: this.key, answer, index };
      delete this.progress.advanceFrom;
      this.save();
    }
    const previous = review.frames[review.index];
    review.index = index;
    const frame = review.frames[index];
    if (auto && !document.hidden && !list.open) {
      const last = index === review.frames.length - 1;
      this.reviewTimer = window.setTimeout(
        () => {
          if (this.review !== review) return;
          if (document.hidden || list.open) {
            this.pauseReview();
            return;
          }
          if (last && this.feedback === "success") this.finishSolution();
          else if (last) this.retry();
          else this.showReview(index + 1, true);
        },
        this.feedback === "success"
          ? Math.max(1650, frame.text.length * 90)
          : Math.max(last ? 3500 : 2300, frame.text.length * 90),
      );
    }
    this.render(
      frame.game.history.length > previous.game.history.length ||
        (index === 0 &&
          this.stage.kind === "problem" &&
          frame.game.history.length > this.stage.initial.history.length),
    );
  }
  private renderSolution(animate: boolean) {
    const { frames, index, done } = this.review!;
    const frame = frames[index],
      last = index === frames.length - 1,
      playing = this.reviewTimer !== undefined;
    const l = this.lesson,
      total = this.count(l.id);
    const pass = frame.game.history.at(-1)?.move === null;
    byId("course-step").textContent =
      l.n + " 路 · 答对了 " + (index + 1) + " / " + frames.length;
    byId("teacher").querySelector("i")!.style.width =
      (100 * (this.step + 1)) / total + "%";
    byId("question").textContent =
      index === 0
        ? "为什么答对了"
        : index % 2
          ? "对方可以这样应"
          : pass
            ? "接下来可以停一手"
            : "接下来你可以这样下";
    const feedback = byId("feedback");
    feedback.dataset.state = "success";
    feedback.textContent = frame.text;
    if (index > 0)
      button("course-actions", "上一步", () =>
        this.showReview(index - 1, false),
      );
    if (!last)
      button(
        "course-actions",
        "下一步",
        () => this.showReview(index + 1, playing),
        "gold",
      );
    if (!done)
      button("course-actions", playing ? "暂停演示" : "继续演示", () =>
        playing ? this.pauseReview() : this.showReview(index, true),
      );
    else button("course-actions", "重看演示", () => this.showReview(0, true));
    const next =
      this.step + 1 < total
        ? l.match && this.step + 2 === total
          ? "开始整局挑战"
          : "下一题"
        : l.id === order.at(-1)
          ? "查看学习记录"
          : "下一课";
    button(
      last ? "course-actions" : "course-foot",
      next,
      () => this.next(),
      last ? "gold" : "",
    );
    button("course-foot", "再试一次", () => {
      this.assisted = false;
      this.retry();
    });
    if (l.id === 30)
      button("course-foot", "连续摆谱", () => this.open(38, 0, false));
    this.draw(frame.game, -1, animate, true);
    if (animate && !pass) this.ping();
    this.highlight(-1);
    this.paintMarks(frame.game, frame.marks);
  }
  private renderReview(animate: boolean) {
    const { frames, index } = this.review!;
    const frame = frames[index];
    const last = index === frames.length - 1;
    const playing = this.reviewTimer !== undefined;
    const feedback = byId("feedback");
    feedback.dataset.state = "retry";
    feedback.textContent = frame.text;
    byId("question").textContent =
      frames.length === 1
        ? "看看原因"
        : index === 0
          ? "你的选择"
          : frame.game.history.length > frames[0].game.history.length
            ? "对方的一种应法"
            : "对照棋形";
    byId("course-step").textContent =
      frame.game.n + " 路 · 错题演示 " + (index + 1) + " / " + frames.length;
    if (index > 0)
      button("course-actions", "上一步", () =>
        this.showReview(index - 1, false),
      );
    if (!last)
      button(
        "course-actions",
        "下一步",
        () => this.showReview(index + 1, playing),
        "gold",
      );
    button(
      "course-actions",
      "再试一次",
      () => this.retry(),
      last ? "gold" : "",
    );
    button("course-actions", playing ? "暂停演示" : "继续演示", () =>
      playing ? this.pauseReview() : this.showReview(index, true),
    );
    if (playing && last) byId("course-step").append(" · 即将重试");
    this.draw(frame.game, -1, animate, true);
    this.highlight(-1);
    this.paintMarks(frame.game, frame.marks);
  }
  private next() {
    const id = this.lesson.id;
    if (this.step + 1 < this.count(id)) {
      this.open(id, this.step + 1);
      return;
    }
    const next = order[order.indexOf(id) + 1];
    if (next) this.open(next);
    else this.catalog();
  }
  private bot() {
    const g = this.game;
    if (this.manual || g.ended || g.turn !== 2) return;
    const fallback = () => {
      this.cancel();
      this.manual = true;
      this.note = "陪练暂不可用，请代白方落子。";
      this.render();
    };
    try {
      const worker = new Worker(new URL("../bot.worker.ts", import.meta.url), {
        type: "module",
      });
      this.worker = worker;
      worker.onmessage = ({ data }) => {
        if (this.worker !== worker) return;
        if (data.error) {
          fallback();
          return;
        }
        this.cancel();
        this.matchMove(data.move);
      };
      worker.onerror = () => {
        if (this.worker === worker) fallback();
      };
      worker.postMessage({ id: 1, position: g });
      this.render();
    } catch {
      fallback();
    }
  }
  private remember() {
    this.progress.matches[this.lesson.id] = this.game.history.map(
      (h) => h.move,
    );
    this.save();
  }
  private matchMove(i: number | null) {
    const g = this.game;
    const error = g.play(i);
    this.note = error || describeMove(g);
    if (!error) {
      this.pinned = -1;
      this.remember();
    }
    this.render(!error && i !== null);
    if (!error) this.bot();
  }
  private undo() {
    this.cancel();
    this.dead.clear();
    this.preview = undefined;
    const g = this.game;
    g.undo();
    if (!this.manual && g.turn === 2) g.undo();
    this.note = "已回到上一个决定。";
    this.pinned = -1;
    this.remember();
    this.render();
  }
  private matchPanel() {
    const g = this.game;
    const act = (label: string, fn: () => void, cls = "") =>
      button("course-actions", label, fn, cls);
    const length = g.history.length;
    if (g.ended) {
      const score = restorePosition(g);
      for (const i of this.dead) score.board[i] = 0;
      const [, b, w] = score.score();
      byId("question").textContent =
        "面积试算 · 黑 " +
        b +
        "，白 " +
        w +
        "（含贴目 7.5）。" +
        (b > w ? "黑" : "白") +
        "领先 " +
        Math.abs(b - w) +
        "。点选整块死子，再点可撤销。争议处请续下。";
      const prompts = [
        "开局想围哪里？",
        "中盘哪块棋最危险？",
        "收官时还有哪条边界能推进？",
      ];
      for (const [j, f] of [0.16, 0.56, 0.9].entries()) {
        act(["开局", "中盘", "收官"][j], () => {
          this.preview = Math.max(0, Math.floor((length - 2) * f));
          this.note = prompts[j];
          this.render();
        });
      }
      if (this.preview !== undefined) {
        byId("question").textContent = "复盘 · 第 " + this.preview + " 手";
        if (this.preview > 0)
          act("上一手", () => {
            this.preview = (this.preview ?? 1) - 1;
            this.render();
          });
        if (this.preview < length)
          act("下一手", () => {
            this.preview = (this.preview ?? 0) + 1;
            this.render();
          });
        act("回到终局", () => {
          this.preview = undefined;
          this.note = "";
          this.render();
        });
        return;
      }
      const unclaimed = g.n * g.n - b - w + 7.5;
      this.note = "";
      if (!g.board.includes(1) || !g.board.includes(2) || unclaimed > g.n) {
        this.note =
          "还有 " +
          unclaimed +
          " 个点未归属。这盘练习先不计完成。请续下，检查双方边界和公点。";
      } else
        act(
          "确认数完",
          () => {
            this.record(true);
            this.next();
          },
          "gold",
        );
      act("继续对弈", () => {
        g.undo();
        g.undo();
        this.dead.clear();
        this.note = "已撤回双方停着。";
        this.remember();
        this.render();
        this.bot();
      });
      return;
    }
    const warning = groups(g).find(
      (x) => x.color === g.turn && x.liberties.size === 1,
    );
    byId("question").textContent = this.worker
      ? "小弈正在思考白棋…"
      : warning
        ? coord(warning.anchor, g.n) + " 只剩一气。试试出逃、连接或反提。"
        : g.passes
          ? "上一手停着。检查边界与死活，再停一手就结束。"
          : length < g.n
            ? "从空盘下到双方停着。先选一片想围的地方。"
            : length < (g.n * g.n) / 2
              ? "看看双方哪块棋需要照顾。能离开这里抢大场吗？"
              : "还有没封住的边界或可争的公点吗？双方连续停着后数棋。";
    if (!this.worker) act("停一手", () => this.activate(null));
    if (length && g.n >= 13 && !this.worker)
      act("看形势", () => {
        const [, black, white] = g.score(0);
        this.note =
          "按当前边界粗计，黑 " +
          black +
          "，白 " +
          white +
          "，未归属 " +
          (g.n * g.n - black - white) +
          "。未加贴目或判死活。检查哪些空还可能被打入。";
        this.render();
      });
    if (length) act("悔棋", () => this.undo());
    act(this.manual ? "交给小弈" : "同屏双人", () => {
      this.cancel();
      this.manual = !this.manual;
      this.progress.manual ??= {};
      this.progress.manual[this.lesson.id] = this.manual;
      this.save();
      this.render();
      this.bot();
    });
  }
  private render(animate = false) {
    const stage = this.stage,
      g = this.game,
      l = this.lesson;
    const guess = stage.kind === "guess";
    this.jump.hidden = guess;
    const demo = this.demoIndex !== undefined;
    byId("teacher").classList.toggle("demonstrating", demo || !!this.review);
    byId("teacher").classList.toggle("reviewing-answer", !!this.review);
    byId("course-options").hidden =
      stage.kind !== "problem" || demo || (!!this.review && !this.review.done);
    byId("guide-toggle").hidden =
      stage.kind !== "problem" || demo || !!this.review;
    byId("guide-text").hidden = !demo;
    byId("question").hidden = demo;
    if (!guess) this.stepPicker();
    const total = this.count(l.id);
    const done = course.filter((c) => this.completed(c.id)).length;
    const act = (label: string, fn: () => void, cls = "") =>
      button("course-actions", label, fn, cls);
    const foot = (label: string, fn: () => void) =>
      button("course-foot", label, fn);
    for (const id of ["choices", "course-actions", "course-foot", "notation"])
      byId(id).replaceChildren();
    byId("course-progress").textContent = done + " / " + course.length + " 课";
    byId("course-title").textContent = guess
      ? "猜下一手"
      : serial(l.id) + "　" + l.title;
    if (this.review)
      return this.feedback === "success"
        ? this.renderSolution(animate)
        : this.renderReview(animate);
    if (this.demoIndex !== undefined)
      return this.renderDemo(this.demoIndex, animate);
    const who = g.turn === 1 ? "黑" : "白";
    const meta = guess
      ? "实战第 " + (stage.cursor + 1) + " 手"
      : stage.kind === "match"
        ? "整局挑战 · " + g.history.length + " 手"
        : "练习 " + (this.step + 1) + " / " + total;
    const type =
      this.feedback === "success"
        ? "完成"
        : this.feedback === "retry"
          ? "看看变化"
          : stage.kind === "problem" && stage.problem.choices
            ? "选择答案"
            : stage.kind === "problem" && stage.problem.kind === "point"
              ? "点选位置"
              : g.ended
                ? "终局"
                : who + "棋落子";
    byId("course-step").textContent = g.n + " 路　·　" + meta + "　·　" + type;
    byId("teacher").querySelector("i")!.style.width =
      100 *
        (guess
          ? (stage.cursor + 1) / stage.record.moves.length
          : (this.step + (this.feedback === "success" ? 1 : 0)) / total) +
      "%";
    if (stage.kind === "match") {
      this.matchPanel();
      foot("重新开局", async () => {
        if (g.history.length && !(await confirmAction("重新开始教学对局？","本盘落子将清空，其他课程进度会保留。","重新开局"))) return;
        delete this.progress.matches[l.id];
        this.open();
      });
    } else if (stage.kind === "guess") {
      const { cursor, record, initial } = stage;
      byId("question").textContent =
        "先想一想，这手要处理哪块棋？点棋盘试下，再和实战比较。";
      act(
        "看实战",
        () => {
          const m = record.moves[cursor];
          this.game = restorePosition(initial);
          this.game.play(m.i, m.color);
          this.feedback = "success";
          this.pinned = -1;
          this.note = "实战 · " + describeMove(this.game);
          const line = initial.history.map((h) => keyOf(h.move, g.n)).join(" ");
          if (line && initial.history[0].board.every((cell) => cell === 0)) {
            const annotated = course
              .filter((item) => item.n === g.n)
              .flatMap((item) => item.problems)
              .find(
                (p) =>
                  !p.black &&
                  !p.white &&
                  !p.kind &&
                  !p.choices &&
                  p.prefix === line &&
                  Object.hasOwn(p.answers, keyOf(m.i, g.n)),
              );
            if (annotated)
              this.note += " " + annotated.answers[keyOf(m.i, g.n)];
          }
          this.render(true);
        },
        "gold",
      );
      act("重新猜", () => this.retry());
      if (this.feedback === "success" && cursor + 1 < record.moves.length)
        act("再猜一手", () => this.guess(record, cursor + 1));
      else if (!g.ended && this.feedback !== "success")
        act("停一手", () => this.activate(null));
    } else {
      const p = stage.problem;
      byId("question").textContent = p.ask;
      if (
        stage.readingIndex !== undefined &&
        stage.readingIndex < readingLine.length
      ) {
        const start = Math.floor(stage.readingIndex / 5) * 5;
        for (let j = start; j < start + 5; j++) {
          const tag = document.createElement("span");
          tag.textContent = j + 1 + " " + readingLine[j];
          byId("notation").append(tag);
        }
        const source = document.createElement("small");
        source.textContent =
          "1987 Mini-Go · 田以生 × 仓桥正行 · Andries Brouwer / CWI";
        byId("notation").append(source);
      }
      if (this.feedback === "ready") {
        if (p.choices)
          for (const choice of p.choices)
            button("choices", choice, () => this.answer(choice));
        if (Object.hasOwn(p.answers, "pass"))
          act("停一手", () => this.activate(null), "gold");
        if (this.hint < 2)
          act(this.hint ? "看答案" : "给点提示", () => this.giveHint());
        if (!p.choices && p.kind !== "illegal")
          act("自由试下", () => {
            this.feedback = "explore";
            this.note = "黑白轮流试下，随时回到题目。";
            this.render();
          });
      } else if (this.feedback === "explore") {
        act("回到题目", () => this.retry(), "gold");
        if (g.history.length > stage.initial.history.length)
          act("退一手", () => {
            g.undo();
            this.note = describeMove(g);
            this.render();
          });
      }
      if (l.match) foot("整局挑战", () => this.open(l.id, total - 1));
      if (l.id === 30) foot("连续摆谱", () => this.open(38, 0, false));
    }
    if (g.n === 19) {
      const wrap = byId("board").parentElement!;
      const enlarged = wrap.classList.contains("magnified");
      foot(enlarged ? "全盘" : "局部放大", () => {
        this.zoom(!enlarged);
        this.render();
      });
    }
    if (!guess) {
      if (this.step > 0)
        foot("上一题", () => this.open(l.id, this.step - 1, false));
      if (this.step > 0) foot("从头学", () => this.open(l.id, 0, true));
      if (
        stage.kind === "problem" &&
        this.feedback !== "success" &&
        this.step + 1 < total
      )
        foot("跳过", () => {
          this.record(false);
          this.next();
        });
    }
    let shown = g;
    if (this.preview !== undefined) {
      shown = restorePosition(g);
      while (shown.history.length > this.preview) shown.undo();
    }
    const feedback = byId("feedback");
    feedback.dataset.state = this.feedback;
    feedback.textContent = this.note;
    this.draw(shown, this.pinned, animate, stage.kind === "problem");
    if (animate) this.ping();
    const mark =
      stage.kind === "problem" &&
      !stage.problem.choices &&
      this.feedback === "ready" &&
      this.hint === 2
        ? Object.keys(stage.problem.answers)[0]
        : null;
    this.highlight(
      mark && mark !== "pass" ? indexOfPoint(mark, g.n) : this.pinned,
    );
    this.annotate(shown);
  }
}
