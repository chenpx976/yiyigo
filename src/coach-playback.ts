import type { Go } from "./engine";
import type { Recommendation } from "./kata";
import { chooseMove, coord, restorePosition } from "./position";
import { explain, side } from "./coach";

export interface Presentation {
  text: string;
  prompt?: boolean;
  game: Go;
  suggestion?: Recommendation;
}

export interface Beat {
  words: string;
  index?: number;
  scene?: Presentation;
  step?: number;
  local?: boolean;
}

// Split at each spoken coordinate. Some phone voices never deliver word boundaries.
function* phrases(text: string): Generator<Beat> {
  let offset = 0;
  for (const words of text.split(/(?=\b[A-HJ-T](?:1[0-9]|[1-9])\b)/)) {
    if (words.trim()) yield { words: words.trim(), index: offset };
    offset += words.length;
  }
}

export function* narration(
  view: Presentation,
  area?: { start: number; split: number; end: number },
): Generator<Beat> {
  const { game, suggestion, text } = view;
  const first = suggestion?.moves[0];
  const start =
    first == null ? -1 : text.indexOf("可试 " + coord(first, game.n));
  let copy: Go | undefined;
  // Use utterance boundaries for the two frames, even on voices without word events.
  const cuts = area
    ? [0, area.start, area.split, area.end, text.length]
    : [0, text.length];
  for (let i = 1; i < cuts.length; i++) {
    for (const beat of phrases(text.slice(cuts[i - 1], cuts[i]))) {
      beat.index = (beat.index ?? 0) + cuts[i - 1];
      // A liberty can be named earlier than the recommendation to play there.
      if (
        start >= 0 &&
        beat.index === start + "可试 ".length &&
        first != null
      ) {
        const after = restorePosition(game);
        if (!after.play(first)) {
          copy = after;
          beat.scene = { game: after, text };
          beat.step = 1;
        }
      }
      yield beat;
    }
  }
  if (!copy || !suggestion) return;
  for (let step = 2; step <= 3 && !copy.ended; step++) {
    const searched = suggestion.moves[step - 1];
    const point = searched === undefined ? chooseMove(copy) : searched;
    if (point == null) break;
    const next = restorePosition(copy);
    if (next.play(point)) break;
    const title = side(copy.turn) + (step === 2 ? "棋可能应在 " : "棋再试 ");
    const words = title + coord(point, copy.n) + "，" + explain(copy, point);
    yield {
      words: title,
      index: 0,
      scene: { text: words, game: copy },
      step,
      local: searched === undefined,
    };
    for (const beat of phrases(words)) {
      if (!beat.index) continue;
      if (beat.index === title.length) beat.scene = { text: words, game: next };
      beat.local = searched === undefined;
      beat.step = step;
      yield beat;
    }
    copy = next;
  }
}

export function chineseVoice() {
  if (!("speechSynthesis" in window)) return;
  return speechSynthesis
    .getVoices()
    .find(
      (v) => v.localService && /^(zh[-_](CN|Hans|TW|Hant)|cmn)/i.test(v.lang),
    );
}

// Only the currently playing utterance can advance the scene. Cancellation may
// dispatch a delayed end or error after a new lesson has already started.
export class Narrator {
  private current?: SpeechSynthesisUtterance;
  private timer?: number;
  private stopped = false;
  constructor(
    private voice: SpeechSynthesisVoice | undefined,
    private show: (beat: Beat) => void,
    private finish: (completed: boolean) => void,
    private speed = () => 1,
    private subtitles = false,
  ) {}

  play(beats: Generator<Beat>) {
    const next = () => {
      if (this.stopped) return;
      const result = beats.next();
      if (result.done) return this.finish(true);
      const beat = result.value;
      if (!this.voice) {
        if (
          !this.subtitles &&
          !beat.index &&
          !beat.scene &&
          !beat.step &&
          !/^[A-HJ-T]\d/.test(beat.words)
        )
          return next();
        this.show(beat);
        this.timer = window.setTimeout(
          next,
          Math.max(
            beat.step ? 1800 : 1200,
            this.subtitles ? beat.words.length * 210 : 0,
          ) / this.speed(),
        );
        return;
      }
      const phrase = new SpeechSynthesisUtterance(beat.words);
      this.current = phrase;
      phrase.voice = this.voice;
      phrase.lang = this.voice.lang;
      phrase.rate = 0.9 * this.speed();
      this.timer = window.setTimeout(
        () => this.finish(false),
        Math.max(20000, beat.words.length * 900),
      );
      phrase.onstart = () => {
        if (this.current === phrase) this.show(beat);
      };
      phrase.onend = () => {
        if (this.current !== phrase) return;
        clearTimeout(this.timer);
        this.current = undefined;
        next();
      };
      phrase.onerror = () => {
        if (this.current === phrase) this.finish(false);
      };
      try {
        speechSynthesis.speak(phrase);
      } catch {
        this.finish(false);
      }
    };
    next();
  }
  stop() {
    this.stopped = true;
    clearTimeout(this.timer);
    if (this.current) {
      this.current = undefined;
      speechSynthesis.cancel();
    }
  }
}
