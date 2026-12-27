import { CandidateMarks } from "./candidate-marks";
import { engineStatus } from "./engine-status";
import { territoryLesson, TerritoryView } from "./territory";
import type { Profile, Features } from "./preferences";
import {
  Narrator,
  chineseVoice,
  narration,
  type Presentation,
} from "./coach-playback";
import { reportEngineError } from "./engine-download";
import { CoachCues } from "./coach-cues";
import "./coach.css";
import { analyzeEyes } from "./eye-shapes";
import { cutCandidates } from "./tactical-hints";
import {
  beforeMove,
  commentary,
  pairCommentary,
  recordCommentary,
  turnLesson,
  observation,
  countLiberties,
  danger,
  explain,
  highlights,
  side,
} from "./coach";
import { coord, restorePosition } from "./position";
import { indexOfPoint } from "./lessons/course";
import type { Advice, Level, Recommendation } from "./kata";
import {
  analyzeMove,
  type Go,
  type HistoryEntry,
  type RecordMove,
} from "./engine";

const el = (id: string) => document.getElementById(id)!;
export function engineLabel(actual: Level, requested: string) {
  return (
    (actual === requested ? "" : "已降级 · ") +
    (actual === "local"
      ? "本地规则"
      : actual === "rave"
        ? "RAVE 模拟"
        : "KataGo " + actual)
  );
}
function recommendation(
  point?: number | null,
  searched?: Recommendation,
): Recommendation | undefined {
  if (point == null) return;
  if (searched?.moves[0] === point) return searched;
  // A forced rescue can supersede the model. Never reuse a different branch.
  return { moves: [point], ratings: [{ point, score: 100 }] };
}
interface Context {
  play: (point: number) => void;
  refreshPlayer: () => void;
  speed: () => number;
  show: (game: Go, point: number) => void;
  pause: () => void;
  practice: (id: number, step: number) => void;
  worker: () => Worker;
  release: (worker: Worker) => void;
  komi: () => number;
  profile: () => Profile;
  shortLesson: () => boolean;
  features: () => Features;
  record: () =>
    | { moves: RecordMove[]; cursor: number; intro: string; playing: boolean }
    | undefined;
}

export class CoachPanel {
  private game!: Go;
  private territory = new TerritoryView((g) => this.ctx.show(g, -1));
  private mapCue?: {
    start: number;
    split: number;
    end: number;
    map: NonNullable<Advice["territory"]>;
    changed: Set<number>;
  };
  private repaintAnalysis?: () => void;
  private candidates = new CandidateMarks();
  private points?: Recommendation;
  private pointPosition?: object;
  private pointProfile?: Profile;
  private pointsOnly = false;
  private pointsTimer?: ReturnType<typeof setTimeout>;

  suspendPoints() {
    clearTimeout(this.pointsTimer);
    this.candidates.clear();
    if (this.pointsOnly) {
      clearTimeout(this.alarm);
      this.pending?.terminate();
      this.pending = undefined;
      this.pointsOnly = false;
      engineStatus.cancel();
    }
  }
  private updatePoints() {
    clearTimeout(this.pointsTimer);
    this.candidates.clear();
    const record = this.ctx.record();
    if (
      !this.game ||
      !this.ctx.features().points ||
      this.disabled ||
      this.game.ended ||
      this.busy ||
      record?.playing ||
      (record && record.cursor >= record.moves.length)
    ) {
      this.suspendPoints();
      return;
    }
    if (this.guess) return;
    if (this.points) return this.candidates.draw(this.game, this.points);
    if (this.pending || this.analyzingRecord || this.trial || this.guess)
      return;
    // Allow a new game, a seek or a lesson to install its regular analysis first.
    this.pointsTimer = setTimeout(
      () => {
        if (
          !this.pending &&
          !this.analyzingRecord &&
          !this.trial &&
          !this.guess &&
          !this.points &&
          this.ctx.features().points &&
          !document.body.classList.contains("learning")
        )
          this.analyze(this.game, false, false, undefined, false, true);
      },
      record ? 420 : 80,
    );
  }
  refreshRange() {
    if (this.panel.hidden || this.disabled) return;
    this.ctx.pause();
    this.defaultNote();
  }
  refreshFeatures(key: keyof Features) {
    if (key === "points") return this.updatePoints();
    el("coach-hint").hidden = !this.ctx.features().hints;
    if (
      this.panel.hidden ||
      this.pending ||
      this.analyzingRecord ||
      this.disabled
    )
      return;
    if (this.repaintAnalysis) this.repaintAnalysis();
    else this.defaultNote();
  }
  private estimate(g: Go, data?: Advice) {
    if (this.ctx.shortLesson()) return "";
    if (
      !this.ctx.features().win ||
      data?.win === undefined ||
      data.lead === undefined
    )
      return "";
    const lead = data.lead;
    return (
      "\n" +
      side(g.turn) +
      "棋胜率约 " +
      Math.round(data.win * 100) +
      "%，预计" +
      (Math.abs(lead) < 0.1
        ? "双方接近"
        : (lead > 0 ? "领先" : "落后") + Math.abs(lead).toFixed(1) + " 目") +
      "。"
    );
  }
  private area(g: Go, data?: Advice) {
    if (
      this.ctx.shortLesson() ||
      !this.ctx.features().territory ||
      !data?.territory
    )
      return "";
    const lesson = territoryLesson(g, data.territory);
    return lesson.changed.size ? "\n" + lesson.text : "";
  }
  private offerAnalysis(analysis: Advice | undefined) {
    // KataGo also predicts no-result, so use both outputs rather than 1 - win.
    if (
      this.ctx.features().win &&
      analysis?.win !== undefined &&
      analysis.loss !== undefined
    ) {
      const meter = el("win-meter");
      const black = this.game.turn === 1 ? analysis.win : analysis.loss;
      const white = this.game.turn === 1 ? analysis.loss : analysis.win;
      const labels = meter.querySelectorAll("span");
      labels[0].textContent = "黑 " + Math.round(black * 100) + "%";
      labels[1].textContent = "白 " + Math.round(white * 100) + "%";
      meter.setAttribute(
        "aria-label",
        "当前局面预计胜率，" +
          labels[0].textContent +
          "，" +
          labels[1].textContent,
      );
      meter.style.setProperty("--black-win", black * 100 + "%");
      meter.style.setProperty("--white-win", white * 100 + "%");
      meter.hidden = false;
    }
    if (!this.ctx.features().territory) return;
    const map = analysis?.territory;
    if (!map) return;
    const { text, changed, split } = territoryLesson(this.game, map);
    this.territory.bind(this.game, map, text, analysis?.backend ?? "KataGo");
    const start = this.cues.view?.text.indexOf(text) ?? -1;
    if (start >= 0 && split && changed.size) {
      this.mapCue = {
        start,
        split: start + split,
        end: start + text.length,
        map,
        changed,
      };
      if (!this.advance) this.territory.preview(this.game, map, changed);
    }
  }
  private selected = -1;
  private cues = new CoachCues();
  private panel = el("coach");
  private engine = "本机讲解";
  private query = el("coach-query") as HTMLInputElement;
  private pending?: Worker;
  private alarm?: ReturnType<typeof setTimeout>;
  private pinned = false;
  // A selected stone, lesson or review may temporarily hide the analysis.
  // Key it by the actual move, never by a reusable turn number.
  private replies = new WeakMap<
    HistoryEntry,
    {
      engine: string;
      response?: Recommendation;
      profile: Profile;
      analysis?: Advice;
    }
  >();
  private bot = false;
  private busy = false;
  private disabled = false;
  trial = false;
  private picking = false;
  private trying = false;
  private guess?: (point: number | null) => void;
  get guessing() {
    return !!this.guess;
  }
  askMove(text: string, answer: (point: number | null) => void) {
    if (this.panel.hidden) this.open();
    this.note(text, "互动猜棋");
    el("coach-assists").hidden = true;
    this.guess = answer;
    this.suspendPoints();
    this.action("揭晓实战", () => answer(null));
    this.ctx.refreshPlayer();
  }
  cancelGuess() {
    if (this.guess) this.recordLesson();
  }
  private analyzingRecord = false;
  private plainRecord = false;
  get canNarrateRecord() {
    return this.plainRecord && !this.panel.hidden && !this.trial;
  }
  private advance?: () => void;
  private betweenMoves?: number;

  get autoLesson() {
    return !!this.advance;
  }
  private setAdvance(next?: () => void) {
    this.advance = next;
    this.ctx.refreshPlayer();
  }
  pauseLesson() {
    if (this.advance || this.playback) this.stopSpeech();
  }
  // Bind only after sync has installed this move's lesson. A seek, close or
  // other interruption clears the continuation even while the AI is thinking.
  playRecord(next: () => void) {
    if (this.panel.hidden) this.open();
    if (this.panel.hidden || document.hidden || !this.ctx.record()) return;
    this.setAdvance(next);
    if (!this.analyzingRecord) this.read(true, true);
  }

  private playback?: {
    narrator: Narrator;
    original: Presentation;
    engine: string;
    preview: boolean;
    button: HTMLElement;
  };
  private stopSpeech(restore = true) {
    clearTimeout(this.betweenMoves);
    if (this.advance) this.setAdvance();
    const running = this.playback;
    if (!running) return;
    this.playback = undefined;
    el("board").removeAttribute("data-live-narration");
    this.territory.erase();
    running.narrator.stop();
    el("coach-read").textContent = "朗读";
    el("coach-guide").textContent = "演示";
    el("coach-engine").textContent = running.engine;
    el("board").inert = this.trial;
    el("coach-actions").inert = false;
    el("coach-tools").inert = false;
    el("coach-form").inert = false;
    this.panel.removeAttribute("data-playing");
    el("coach-caption").hidden = true;
    if (restore && running.preview) {
      this.ctx.show(
        running.original.game,
        this.pinned
          ? (running.original.suggestion?.moves[0] ?? this.selected)
          : this.selected,
      );
      this.cues.show(running.original);
    }
    this.cues.highlight();
    if (restore && this.analyzingRecord) this.recordLesson();
  }
  private read(spoken: boolean, continuous = false) {
    const button = el(spoken ? "coach-read" : "coach-guide");
    const stopping = this.playback?.button === button;
    if (!continuous) {
      this.stopSpeech();
      if (stopping) return;
      this.ctx.pause();
    }
    if (this.analyzingRecord) {
      engineStatus.cancel();
      el("coach-engine").textContent = "名局讲解";
      clearTimeout(this.alarm);
      this.pending?.terminate();
      this.pending = undefined;
    }
    const original = this.cues.view;
    if (!original) return this.stopSpeech();
    const voice = spoken ? chineseVoice() : undefined;
    if (this.territory.active) this.territory.close();
    this.territory.erase();
    let phase: "before" | "after" | undefined;
    const narrator = new Narrator(
      voice,
      (beat) => {
        if (this.playback?.narrator !== narrator) return;
        if (beat.scene) {
          this.playback.preview = true;
          this.ctx.show(beat.scene.game, -1);
          this.cues.show(beat.scene);
          el("coach-guide").hidden = false;
          el("coach-engine").textContent =
            (beat.local ? "本机示例" : "试演") + " · 第 " + beat.step + " 手";
        }
        const cue = this.mapCue;
        const at = beat.index ?? -1;
        if (cue && !beat.step && at >= cue.start && at < cue.end) {
          const next = at < cue.split ? "before" : "after";
          if (phase !== next) {
            phase = next;
            const frame = restorePosition(this.game);
            if (phase === "before") frame.undo();
            this.playback.preview = true;
            this.ctx.show(frame, -1);
            this.territory.draw(frame, cue.map[phase]!, cue.changed);
            el("board").dataset.territory = phase;
            el("coach-engine").textContent =
              phase === "before" ? "地盘 · 落子前" : "地盘 · 落子后";
          }
        } else if (phase) {
          this.territory.erase();
          if (!beat.scene)
            el("coach-engine").textContent = this.playback.engine;
          phase = undefined;
        }
        el("board").toggleAttribute(
          "data-live-narration",
          !beat.step && !phase && !this.trial,
        );
        this.cues.highlight(beat.index);
        if (continuous) {
          const caption = el("coach-caption");
          caption.hidden = false;
          const text = this.cues.view?.text ?? beat.words;
          const at = beat.index ?? 0;
          const focus = document.createElement("mark");
          focus.textContent = text.slice(at, at + beat.words.length);
          caption.replaceChildren(
            text.slice(0, at),
            focus,
            text.slice(at + beat.words.length),
          );
          caption.scrollTop = Math.max(0, focus.offsetTop - 12);
        }
      },
      (completed) => {
        if (this.playback?.narrator !== narrator) return;
        const next = this.advance;
        this.stopSpeech();
        if (!next) return;
        if (!completed) {
          el("coach-engine").textContent = "语音中断 · 已暂停";
          return;
        }
        const record = this.ctx.record();
        if (!record || record.cursor >= record.moves.length) return;
        // Leave the real position visible briefly after the last variation.
        this.setAdvance(next);
        this.betweenMoves = window.setTimeout(() => {
          if (this.advance === next && !document.hidden) next();
        }, 600 / this.ctx.speed());
      },
      this.ctx.speed,
      continuous,
    );
    this.playback = {
      narrator,
      original,
      engine: el("coach-engine").textContent!,
      preview: false,
      button,
    };
    el("board").inert = true;
    el("coach-actions").inert = true;
    el("coach-tools").inert = true;
    el("coach-form").inert = true;
    this.panel.dataset.playing = "";
    if (continuous) {
      el("coach-caption").textContent = original.text;
      el("coach-caption").hidden = false;
    }
    if (continuous && !voice)
      el("coach-engine").textContent = "无中文语音 · 演示中";
    button.textContent = "停止";
    narrator.play(narration(original, this.mapCue));
  }
  pick(i: number) {
    if (this.guess) {
      if (!this.game.board[i]) this.guess(i);
      return true;
    }
    if (this.trying) {
      this.tryPoint(i);
      return true;
    }
    if (!this.picking) return false;
    this.ask(coord(i, this.game.n));
    return true;
  }

  constructor(private ctx: Context) {
    el("ask-coach").onclick = () =>
      this.panel.hidden ? this.open() : this.close();
    el("coach-close").onclick = () => this.close();
    this.cues.interrupt = () => this.stopSpeech();
    el("coach-guide").onclick = () => this.read(false);
    if ("speechSynthesis" in window) {
      const refresh = () => {
        el("coach-read").hidden = !chineseVoice();
      };
      refresh();
      speechSynthesis.addEventListener("voiceschanged", refresh);
      el("coach-read").onclick = () => this.read(true);
    }
    el("coach-point").onclick = () => {
      if (this.game.ended) return this.report();
      if (this.busy) return this.note("等小弈落子后再试。");
      this.note("点一个空点预览这手棋，或点一块棋数气。这次点击不会落子。");
      this.picking = true;
      this.action("取消试下", () => this.last());
    };
    el("coach-hint").onclick = () => this.hint();
    el("coach-last").onclick = () => this.last();
    el("coach-danger").onclick = () => this.risks();
    el("coach-review").onclick = () => this.report();
    this.setupMobileReading();
    el("coach-ask").onclick = () => {
      const show = el("coach-ask").getAttribute("aria-expanded") !== "true";
      el("coach-ask").setAttribute("aria-expanded", String(show));
      el("coach-ask").textContent = show ? "返回" : "更多";
      if (show) this.stopSpeech();
    };
    el("coach-form").onsubmit = (e) => {
      this.query.blur();
      e.preventDefault();
      this.ask(this.query.value.trim());
    };
    el("focus-toggle").addEventListener("click", () => this.close());
    document.addEventListener("keydown", (e) => {
      if (
        e.key === "Escape" &&
        !document.querySelector("dialog[open]") &&
        !this.panel.hidden
      ) {
        if (this.territory.active) this.territory.close();
        else if (this.playback || this.advance) this.stopSpeech();
        else if (this.trial) this.defaultNote();
        else this.close();
      }
    });
  }

  // Page long explanations in whole lines. Keep the board and controls stationary.
  private setupMobileReading() {
    const note = el("coach-note"),
      next = el("coach-page"),
      box = el("coach-copy");
    let page = 0;
    const layout = () => {
      if (!box.clientHeight || getComputedStyle(note).overflowY !== "hidden") {
        note.style.removeProperty("height");
        next.hidden = true;
        note.scrollTop = 0;
        return;
      }
      const line = parseFloat(getComputedStyle(note).lineHeight);
      const step = Math.max(1, Math.floor(box.clientHeight / line)) * line;
      note.style.height = step + "px";
      const count =
        note.scrollHeight <= note.clientHeight + 1
          ? 1
          : Math.ceil(note.scrollHeight / step);
      page %= count;
      note.scrollTop = page * step;
      next.hidden = count <= 1;
      next.textContent = page + 1 + "/" + count + " ›";
      next.setAttribute(
        "aria-label",
        "讲解第 " + (page + 1) + " 页，共 " + count + " 页，点按翻页",
      );
    };
    this.cues.reveal = (link) => {
      if (next.hidden || !note.clientHeight) return;
      const y =
        link.getBoundingClientRect().top -
        note.getBoundingClientRect().top +
        note.scrollTop;
      page = Math.max(
        0,
        Math.floor((y + link.offsetHeight / 2) / note.clientHeight),
      );
      layout();
    };
    next.onclick = () => {
      this.stopSpeech();
      page++;
      layout();
    };
    new ResizeObserver(layout).observe(box);
    new MutationObserver(() => {
      page = 0;
      layout();
    }).observe(note, { childList: true, characterData: true, subtree: true });
  }

  private clear() {
    el("win-meter").hidden = true;
    el("coach-assists").hidden = false;
    this.repaintAnalysis = undefined;
    this.territory.clear();
    this.mapCue = undefined;
    el("coach-ask").setAttribute("aria-expanded", "false");
    el("coach-ask").textContent = "更多";
    if (this.analyzingRecord || this.pending) engineStatus.cancel();
    this.plainRecord = false;
    this.analyzingRecord = false;
    this.stopSpeech(false);
    this.picking = false;
    this.trying = false;
    this.panel.removeAttribute("data-question");
    if (this.guess) {
      this.guess = undefined;
      this.ctx.refreshPlayer();
    }
    this.pending?.terminate();
    this.pending = undefined;
    if (this.pointsOnly) this.updatePoints();
    this.pointsOnly = false;
    clearTimeout(this.alarm);
    this.cues.clear();
    document.querySelector("[data-advice]")?.removeAttribute("data-advice");
    this.trial = false;
    el("board").inert = false;

    el("coach-tools").hidden = false;
    el("coach-form").hidden = false;
    document.querySelector<HTMLElement>(".position-ribbon")!.inert = false;
    el("mark-tools").inert = false;
    el("play-panel").inert = false;
    el("review-panel").inert = false;
    el("coach-actions").replaceChildren();
  }
  private restore() {
    const repaint =
      this.territory.active ||
      this.pinned ||
      this.trial ||
      this.playback?.preview;
    this.clear();
    if (repaint) this.ctx.show(this.game, this.selected);
    this.pinned = false;
  }
  close() {
    this.restore();
    this.panel.hidden = true;
    this.updatePoints();
    el("ask-coach").setAttribute("aria-expanded", "false");
  }
  open() {
    if (this.disabled) return;
    this.ctx.pause();
    this.panel.hidden = false;
    el("ask-coach").setAttribute("aria-expanded", "true");
    this.defaultNote();
    if (getComputedStyle(el("coach-note")).overflowY !== "hidden")
      this.panel.scrollIntoView({ block: "nearest" });
  }
  sync(
    game: Go,
    selected: number,
    bot: boolean,
    disabled: boolean,
    engine?: string,
    reply?: Recommendation,
    analysis?: Advice,
  ) {
    this.suspendPoints();
    this.clear();
    this.pinned = false;
    this.game = game;
    this.selected = selected;
    this.bot = bot;
    this.busy = bot && game.turn === 2 && !game.ended;
    const last = game.history.at(-1);
    if (last && engine)
      this.replies.set(last, {
        engine,
        response: reply,
        analysis,
        profile: this.ctx.profile(),
      });
    const replyForMove = this.currentReply();
    const position = last ?? game;
    if (
      this.pointPosition !== position ||
      this.pointProfile !== this.ctx.profile()
    ) {
      this.pointPosition = position;
      this.pointProfile = this.ctx.profile();
      this.points = replyForMove?.response;
    }
    this.engine = replyForMove?.engine ?? "本机讲解";
    engineStatus.sync(
      last ?? game,
      game.history.length,
      this.ctx.profile(),
      disabled
        ? ""
        : this.ctx.record()
          ? "名局回响"
          : bot
            ? "小弈陪练"
            : "双人对弈 · 小弈分析",
      replyForMove?.analysis,
    );
    this.disabled = disabled;
    el("coach-hint").hidden = !this.ctx.features().hints;
    el("ask-coach").hidden = disabled;
    el("ask-coach").textContent = this.ctx.record() ? "AI 讲解" : "问小弈";
    if (disabled) this.close();
    else if (!this.panel.hidden) this.defaultNote();
    this.updatePoints();
  }
  private defaultNote() {
    if (this.ctx.record() && this.selected < 0) this.recordLesson();
    else if (this.game.ended) this.report();
    else if (this.selected >= 0 && this.game.board[this.selected])
      this.note(countLiberties(this.game, this.selected));
    else if (this.bot && !this.busy && this.game.history.length)
      this.question();
    else this.last();
  }
  private note(
    text: string,
    engine = this.engine,
    suggestion?: Recommendation,
    prompt = false,
  ) {
    this.restore();
    this.cues.show({ text, game: this.game, suggestion, prompt });
    el("coach-engine").textContent = engine;
  }
  private action(name: string, fn: () => void) {
    const b = document.createElement("button");
    b.textContent = name;
    b.onclick = fn;
    el("coach-actions").append(b);
  }
  private pin(point: number) {
    this.pinned = true;
    this.ctx.show(this.game, point);
    document
      .querySelectorAll("#board .intersection")
      [point]?.setAttribute("data-advice", "");
  }
  private currentReply() {
    const last = this.game.history.at(-1);
    const value = last && this.bot ? this.replies.get(last) : undefined;
    return value?.profile === this.ctx.profile() ? value : undefined;
  }
  private freshRisk() {
    const g = this.game,
      last = g.history.at(-1)?.move;
    return danger(g).find(
      (c) =>
        last == null ||
        c.stones.has(last) ||
        g.neighbors(last).some((i) => c.stones.has(i)),
    );
  }
  private question(stage: "ask" | "try" | "hint" = "ask") {
    const g = this.game,
      risk = this.freshRisk();
    const { context, plan } = turnLesson(
      g,
      true,
      this.currentReply()?.response?.moves[0],
    );
    const own = risk?.color === g.turn;
    const anchor = risk && coord(risk.anchor, g.n);
    const prompt = risk
      ? own
        ? `看看 ${anchor} 这 ${risk.stones.size} 颗黑子，只剩一口气。怎么才能保住它们？`
        : `白棋 ${anchor} 这一块只剩一口气。你能找到最后的空点吗？`
      : this.ctx.shortLesson() && plan.point !== undefined
        ? "可以试试 " + coord(plan.point, g.n) + "，" + plan.text
        : observation(g);
    if (stage === "ask") {
      const analysis = this.currentReply()?.analysis;
      this.note(
        (this.ctx.shortLesson() ? pairCommentary(g) : context) +
          this.area(g, analysis) +
          this.estimate(g, analysis) +
          (this.ctx.features().hints ? "\n" + prompt : ""),
        this.engine,
        undefined,
        true,
      );
      this.offerAnalysis(analysis);
    } else if (stage === "try") {
      this.note(
        prompt + "\n点一个空点试走，确认后才落子。",
        "试走 · 不计入棋局",
      );
      this.trying = true;
    } else {
      const hint =
        plan.point == null
          ? "先看还没占的角，再找能接应同伴的空点。"
          : analyzeMove(g, plan.point).connected > 1
            ? "看看哪两块黑棋之间只隔一个空点。占住它，就能让两块棋共用气。"
            : g.neighbors(plan.point).some((i) => g.board[i] === 2)
              ? "先找白棋旁边的空点。试着占住其中一个，看看白棋还能往哪里走。"
              : "把棋盘分成四块，先看" +
                (plan.point % g.n < g.n / 2 ? "左" : "右") +
                (Math.floor(plan.point / g.n) < g.n / 2 ? "上" : "下") +
                "这一带，找个既有空间、又能接应同伴的点。";
      this.note(
        risk
          ? countLiberties(g, risk.anchor) +
              (own
                ? "看看往外长能增加几口气，也可以找找能反提的白子。"
                : "如果占住最后一口气，会提掉几颗白子？")
          : hint,
        "提示",
      );
      if (risk) this.pin(risk.anchor);
    }
    this.panel.dataset.question = stage;
    if (stage === "try") this.action("取消试走", () => this.question());
    else this.action("我来试试", () => this.question("try"));
    if (!this.ctx.features().hints) return;
    if (stage === "hint") this.action("看推荐点", () => this.analyze(g));
    else this.action("给点提示", () => this.question("hint"));
    this.action("看演示", () => {
      this.last();
      if (this.cues.view?.suggestion) this.read(false);
      else this.analyze(g, false, false, undefined, true);
    });
  }
  private tryPoint(point: number) {
    const game = this.game;
    const copy = restorePosition(game);
    const error = copy.play(point);
    if (error) {
      this.question("try");
      this.cues.show({
        game,
        text:
          (game.board[point] ? countLiberties(game, point) : error) +
          " 换个空点试试。",
      });
      return;
    }
    const risk = this.freshRisk();
    let feedback = explain(game, point);
    if (
      risk?.color === game.turn &&
      copy.group(risk.anchor).liberties.size === 1
    ) {
      const liberty = [...copy.group(risk.anchor).liberties][0];
      if (analyzeMove(copy, liberty).captured.includes(risk.anchor))
        feedback += `但白棋在 ${coord(liberty, game.n)} 仍能提掉 ${coord(risk.anchor, game.n)} 这一块。`;
    }
    this.demo(game, [point], "", "试走 · 未落子", 1);
    this.cues.show({
      game: copy,
      text: `如果下在 ${coord(point, game.n)}，${feedback}`,
    });
    el("coach-actions").replaceChildren();
    this.action("就下这里", () => {
      this.restore();
      this.ctx.play(point);
    });
    this.action("换个点", () => {
      this.restore();
      this.question("try");
    });
    this.action("回到原局", () => this.defaultNote());
  }
  private last() {
    const g = this.game;
    const index = g.history.length - 1;
    const mine = this.bot && index > 0 && g.history[index].color === 2;
    const response = this.currentReply()?.response;
    const { text, plan, context } = turnLesson(g, this.bot, response?.moves[0]);
    const analysis = this.currentReply()?.analysis;
    const hints = this.ctx.features().hints;
    const lesson =
      (this.ctx.shortLesson() ? pairCommentary(g) : context) +
      this.area(g, analysis) +
      this.estimate(g, analysis) +
      (hints ? text.slice(context.length) : "");
    this.note(
      lesson,
      this.engine,
      hints ? recommendation(plan.point, response) : undefined,
    );
    this.offerAnalysis(analysis);
    if (!hints) return;
    const point = plan.point,
      threat = plan.threat;
    if (point !== undefined)
      this.action("试下 " + coord(point, g.n), () =>
        this.demo(g, [point], text, "应对演示", 1),
      );
    if (threat !== undefined)
      this.action("不救会怎样", () =>
        this.demo(g, [null, threat], text, "假设先停一手", 2),
      );
    if (index >= 0 && !this.busy && !g.ended && threat === undefined) {
      const j = mine ? index - 1 : index;
      this.action(mine ? "再看我的一手" : "回看这手", () => this.replay(j));
    }
    if (!this.busy && !g.ended)
      this.action("推荐下一手", () => this.analyze(this.game));
  }
  private risks() {
    const all = danger(this.game);
    this.note(
      all.length
        ? "共有 " +
            all.length +
            " 块棋只剩一口气。点下方坐标，在棋盘上找出它的最后一口气。"
        : "目前没有只剩一口气的棋块。点棋子可以数气，留意斜着相邻的棋还没有实连。",
    );
    for (const c of all.slice(0, 6))
      this.action(side(c.color) + coord(c.anchor, this.game.n), () => {
        this.note(countLiberties(this.game, c.anchor));
        this.pin(c.anchor);
        this.action("再看其他棋块", () => this.risks());
      });
    if (all.length) this.pin(all[0].anchor);
  }
  private hint() {
    if (this.game.ended) return this.report();
    if (this.busy) return this.note("小弈正在应手。先看看刚才那颗棋有几口气。");
    const c = danger(this.game)[0];
    this.note(
      c
        ? c.color === this.game.turn
          ? "哪块棋只剩一口气了？试着找一手让它长出去。"
          : "对方有棋只剩一口气。你能找到最后那个空点吗？"
        : observation(this.game),
    );
    if (c)
      this.action("圈出棋块", () => {
        this.pin(c.anchor);
        this.cues.show({
          text: countLiberties(this.game, c.anchor),
          game: this.game,
        });
      });
    if (this.ctx.features().hints)
      this.action("看推荐点", () => this.analyze(this.game));
  }
  private recordLesson() {
    const record = this.ctx.record();
    if (!record) return;
    const { cursor, moves, playing } = record;
    const g = this.game;
    const text = cursor
      ? this.ctx.shortLesson()
        ? pairCommentary(g)
        : record.intro + recordCommentary(g)
      : "这局共 " +
        moves.length +
        " 手。点右箭头逐手看讲解，点「实战后续」看开局。";
    this.note(text, "名局讲解");
    this.recordActions();
    if (
      !cursor ||
      cursor >= moves.length ||
      g.ended ||
      playing ||
      moves[cursor].color !== g.turn
    )
      return;
    // Avoid starting another model while the reader drags the record timeline.
    this.analyzingRecord = true;
    engineStatus.start();
    el("coach-engine").textContent = "名局讲解 · 分析中";
    this.alarm = setTimeout(() => this.analyze(g, false, false, text), 400);
  }
  private recordActions() {
    const record = this.ctx.record();
    if (!record) return;
    const { moves, cursor } = record;
    if (cursor < moves.length) {
      const line: (number | null)[] = [];
      let turn = this.game.turn;
      for (const move of moves.slice(cursor, cursor + 3)) {
        if (move.color !== turn) break;
        line.push(move.i);
        turn = turn === 1 ? 2 : 1;
      }
      if (line.length)
        this.action("实战后续", () => {
          this.ctx.pause();
          this.demo(this.game, line, "棋谱实战", "实战后续", 1);
        });
    }
    if (cursor && this.ctx.features().hints)
      this.action("分析这手", () =>
        this.analyze(beforeMove(this.game, cursor - 1), true),
      );
  }
  private analyze(
    g: Go,
    compare = false,
    showEstimate = false,
    recordText?: string,
    demonstrate = false,
    pointsOnly = false,
  ) {
    if (g.ended) return this.report();
    if (this.busy) return this.note("等小弈落子后，再看下一手。");
    if (showEstimate && !this.ctx.features().win)
      return this.note("胜率目差已关闭。点引擎状态可以开启。");
    if (
      !pointsOnly &&
      !recordText &&
      !showEstimate &&
      !this.ctx.features().hints
    )
      return this.note("落子提示已关闭。点引擎状态可以开启。");
    if (!recordText && !pointsOnly)
      this.note(
        "正在为" + side(g.turn) + "棋找下一手，首次使用需加载本机模型…",
        "本机分析",
      );
    const profile = this.ctx.profile();
    const played = compare
      ? this.game.history[g.history.length].move
      : undefined;
    engineStatus.start();
    this.pointsOnly = pointsOnly;
    const fallback = (reason = "引擎响应超时") => {
      if (pointsOnly) {
        this.suspendPoints();
        engineStatus.fail(reason, "推荐失败");
        return;
      }
      engineStatus.fail(reason, recordText ? "本机讲解" : "分析失败");
      if (recordText) {
        const next = this.advance;
        this.note(recordText, "名局讲解");
        this.recordActions();
        if (next) this.playRecord(next);
        return;
      }
      this.note(
        "暂时无法分析。可以先点「谁有危险」数气，或切换到启蒙模式再试。",
      );
    };
    try {
      const w = (this.pending = this.ctx.worker());
      this.alarm = setTimeout(
        fallback,
        profile.level === "b20"
          ? 130000
          : profile.level === "b15"
            ? 70000
            : 30000,
      );
      w.onerror = (event) => {
        if (this.pending === w) fallback(event.message || "引擎启动失败");
      };
      w.onmessage = ({ data }: MessageEvent<Advice & { error?: string }>) => {
        if (this.pending !== w) return;
        reportEngineError(data.error || data.warning, profile.level);
        if (data.error) return fallback(data.error);
        engineStatus.done(data);
        this.pending = undefined;
        this.pointsOnly = false;
        clearTimeout(this.alarm);
        if (data.warning && data.engine === "rave") w.terminate();
        else this.ctx.release(w);
        if (!compare) {
          this.points = data.suggestion ??
            recommendation(data.move) ?? { moves: [], ratings: [] };
          this.updatePoints();
        }
        if (pointsOnly) return;
        const render = () => {
          const { hints, win: showWin } = this.ctx.features();
          const { move, reply, engine, lead, win } = data;
          const name = engineLabel(engine, profile.level);
          const area = this.area(g, data);
          const outlook = this.estimate(g, data);
          const title =
            (recordText
              ? [recordText, area.trim(), outlook.trim()]
                  .filter(Boolean)
                  .join(" ") + "\n小弈建议 · "
              : area) +
            side(g.turn) +
            (move === null ? "棋可考虑" : "棋可试 " + coord(move, g.n) + "。");
          const actual = played == null ? "停一手" : coord(played, g.n);
          const diff = showWin ? data.difference : undefined;
          const context = !compare
            ? ""
            : move === played
              ? "实战和小弈选了同一手。"
              : played === null
                ? "实战停了一手。"
                : "实战下在" + actual + "。";
          const estimate =
            diff === undefined
              ? ""
              : Math.abs(diff) < 1
                ? "两种下法的估计目差不到 1 目。"
                : "模型粗估，这手比实战" +
                  (diff > 0 ? "多" : "少") +
                  "约 " +
                  Math.abs(diff).toFixed(1) +
                  " 目。";
          const text = hints
            ? context +
              title +
              (recordText && this.ctx.shortLesson() && move !== null
                ? ""
                : explain(g, move)) +
              estimate
            : (recordText ?? commentary(g, g.history.length - 1)) +
              area +
              outlook;
          const suggestion = hints
            ? recommendation(move, data.suggestion)
            : undefined;
          const next = recordText && this.advance;
          if (compare) this.demo(g, [], text, name, 0, suggestion);
          else this.note(text, name, suggestion);
          if (!compare) this.offerAnalysis(data);
          if (recordText) {
            this.plainRecord =
              recordText ===
              (this.ctx.shortLesson()
                ? pairCommentary(g)
                : recordCommentary(g));
            this.recordActions();
          }
          if (next) this.playRecord(next);
          if (demonstrate && suggestion) this.read(false);
          if (hints && move !== null) {
            if (!compare && !recordText) this.pin(move);
            this.action(recordText ? "试下建议" : "试下这手", () =>
              this.demo(
                g,
                reply === undefined ? [move] : [move, reply],
                text,
                name,
                1,
              ),
            );
          }
          if (hints && showWin && win !== undefined && lead !== undefined) {
            const estimatePosition = () => {
              this.cues.show({
                text:
                  text +
                  "\n" +
                  side(g.turn) +
                  "棋胜率约 " +
                  Math.round(win * 100) +
                  "%，预计" +
                  (lead >= 0 ? "领先" : "落后") +
                  Math.abs(lead).toFixed(1) +
                  " 目（贴 " +
                  this.ctx.komi() +
                  "）。仅供参考，盘面明暗表示影响力。",
                game: g,
                suggestion,
              });
            };
            if (showEstimate) estimatePosition();
            else if (!recordText) this.action("形势估计", estimatePosition);
          } else if (showEstimate && showWin && !outlook)
            this.cues.show({
              text: text + "当前引擎不估算胜率，请在设置中选择 KataGo。",
              game: g,
              suggestion,
            });
          if (!compare) this.repaintAnalysis = render;
        };
        render();
      };
      w.postMessage({
        id: 0,
        played,
        ...profile,
        base: new URL(import.meta.env.BASE_URL, document.baseURI).href,
        position: g,
        komi: this.ctx.komi(),
      });
    } catch (error) {
      fallback(String(error));
    }
  }
  private demo(
    start: Go,
    line: (number | null)[],
    text: string,
    name: string,
    step = 0,
    suggestion?: Recommendation,
  ) {
    const copy = restorePosition(start);
    for (const p of line.slice(0, step))
      if (copy.play(p)) return this.note("这条变化已不可用，请重新分析。");
    this.clear();
    this.pinned = false;
    this.cues.show({
      text:
        "演示 · " + (step ? commentary(copy, copy.history.length - 1) : text),
      game: copy,
      suggestion,
    });
    el("coach-engine").textContent = name;
    el("coach-assists").hidden = true;
    this.trial = true;
    el("board").inert = true;
    el("play-panel").inert = true;
    el("review-panel").inert = true;
    el("coach-tools").hidden = true;
    el("coach-form").hidden = true;
    document.querySelector<HTMLElement>(".position-ribbon")!.inert = true;
    el("mark-tools").inert = true;
    this.ctx.show(copy, line[step - 1] ?? -1);
    if (step < line.length)
      this.action(
        name === "实战后续"
          ? "下一手实战"
          : step
            ? "看对方应手"
            : name === "实战回看"
              ? "看实战"
              : "试下这手",
        () => this.demo(start, line, text, name, step + 1),
      );
    if (step > 0)
      this.action("退一步", () => this.demo(start, line, text, name, step - 1));
    if (name === "实战回看" && this.ctx.features().hints)
      this.action("对比小弈下法", () => this.analyze(start, true));
    this.action("回到原局", () => this.defaultNote());
  }
  private replay(i: number) {
    const start = beforeMove(this.game, i);
    const moves = this.game.history.slice(i, i + 2);
    const line = moves
      .slice(0, moves[1]?.color === moves[0].color ? 1 : 2)
      .map((h) => h.move);
    this.demo(start, line, commentary(this.game, i), "实战回看");
  }
  private report() {
    if (this.busy) return this.note("等小弈应手后再回看。");
    const points = highlights(this.game, this.bot);
    const tip =
      points[0]?.course === 31
        ? "棋子被提之前，先找它的最后一口气，看看能否救出。"
        : points[0]?.course === 2
          ? "留意落子后只剩一气的位置。"
          : "看看棋子落下前后，双方的气有什么变化。";
    this.note(
      points.length
        ? "本局 " + this.game.history.length + " 手。" + tip + "点选一手回看。"
        : "还没有可回看的落子。先下一手，再来看看。",
      "本机复盘",
    );
    for (const p of points)
      this.action("第 " + (p.index + 1) + " 手 · " + p.title, () => {
        this.replay(p.index);
        this.action("专项练习", () => {
          this.close();
          this.ctx.practice(p.course, p.step);
        });
      });
  }
  private eyes(i: number) {
    const eyes = i >= 0 ? analyzeEyes(this.game, i) : null;
    this.note(
      eyes?.note ||
        "两只独立的真眼通常能做活。先点棋块，再问「能活吗」。复杂死活需要继续试下。",
    );
    if (eyes) this.pin(i);
    this.action("练习真眼与假眼", () => {
      this.close();
      this.ctx.practice(8, 0);
    });
  }
  private ask(q: string) {
    const g = this.game;
    this.query.value = "";
    if (
      /怎么应|如何应|怎么回|怎么接|如何回|怎么办|意图|对方.*想|为什么.*这么|为啥.*这么/.test(
        q,
      )
    )
      return this.last();
    const key = q.toUpperCase().match(/[A-Z]\d+/)?.[0];
    if (key) {
      let i: number;
      try {
        i = indexOfPoint(key, g.n);
      } catch {
        return this.note(
          "坐标不在当前棋盘内。围棋列号跳过 I，行号从下往上数。",
        );
      }
      if (i === g.history.at(-1)?.move && /为什么|为啥|怎么走/.test(q))
        return this.last();
      if (/眼|活|死/.test(q)) return this.eyes(i);
      if (g.ended && !g.board[i]) return this.report();
      const a = g.board[i] ? null : analyzeMove(g, i);
      const detail = a ? explain(g, i) : countLiberties(g, i);
      const count =
        a && !a.error && !detail.includes("口气")
          ? "落下后这块棋有 " + a.liberties + " 口气。"
          : "";
      this.note(a ? key + " · " + detail + count : detail);
      this.pin(i);
      if (a && !this.busy && !a.error)
        this.action("试下这手", () =>
          this.demo(g, [i], explain(g, i), "本机试下", 1),
        );
      return;
    }
    if (/眼|活|死/.test(q)) return this.eyes(this.selected);
    if (/断点|切断/.test(q)) {
      const cuts = cutCandidates(g);
      this.note(
        cuts.length
          ? "可以试着从这些点切断对手的潜在联系。能否切成功，还要看对方应手。"
          : "暂时没找到可直接插入的断点。斜连和跳连仍然需要看对方能否切断。",
      );
      for (const c of cuts.slice(0, 5))
        this.action(coord(c.point, g.n), () => this.ask(coord(c.point, g.n)));
      return;
    }
    if (/危险|吃|救|逃/.test(q)) return this.risks();
    if (/复盘|错/.test(q)) return this.report();
    if (/上一步|上一手|刚才|上手/.test(q)) return this.last();
    if (/推荐|下哪|怎么下|下一手|形势|胜率|领先|谁赢/.test(q))
      return this.analyze(g, false, /形势|胜率|领先|谁赢/.test(q));
    if (/气/.test(q) && this.selected >= 0 && g.board[this.selected])
      return this.note(countLiberties(g, this.selected));
    if (/连|断/.test(q))
      return this.note(
        "只有上下左右直接相邻的同色棋子才共享气。细丝表示可能接上，对方仍能抢占断点。",
      );
    if (/对方|为什么/.test(q)) return this.last();
    this.note(
      "我能帮你数气、看危险、讲上一手和推荐落点。试试输入「E5 能下吗」或「谁有危险」。",
    );
  }
}
