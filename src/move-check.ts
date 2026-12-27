import type { Advice, Level } from "./kata";
import type { Go } from "./engine";
import { coord } from "./position";

export const checks = {
  smart: { level: "b6", threshold: 8, timeout: 1800 },
  strict: { level: "b10", threshold: 4, timeout: 3000 },
} as const;
export type Check = keyof typeof checks;
export function assess(mode: Check, data: Advice, n: number, point: number) {
  const { difference, move } = data;
  if (data.engine !== checks[mode].level) return null;
  if (move === point) return "";
  if (difference === undefined || !Number.isFinite(difference)) return null;
  if (difference < checks[mode].threshold) return "";
  return (
    "小弈估计，这手比" +
    (move === null ? "停一手" : coord(move, n)) +
    "少约 " +
    Math.round(difference) +
    " 目。"
  );
}
export function checkMove(
  ctx: { worker: (level: Level) => Worker; release: (w: Worker) => void },
  mode: Check,
  game: Go,
  point: number,
  done: (message: string | null) => void,
) {
  const { level, timeout } = checks[mode];
  let w: Worker | undefined;
  let stopped = false;
  const cancel = () => {
    stopped = true;
    clearTimeout(timer);
    w?.terminate();
    w = undefined;
  };
  const fail = () => {
    if (!stopped) {
      cancel();
      done(null);
    }
  };
  const timer = setTimeout(fail, timeout);
  try {
    w = ctx.worker(level);
    w.onerror = fail;
    w.onmessage = ({ data }: MessageEvent<Advice>) => {
      if (!w || stopped) return;
      const result = assess(mode, data, game.n, point);
      if (result === null) return fail();
      ctx.release(w);
      w = undefined;
      cancel();
      done(result);
    };
    w.postMessage({
      id: 0,
      guard: true,
      level,
      depth: "quick",
      played: point,
      position: game,
      base: new URL(import.meta.env.BASE_URL, document.baseURI).href,
    });
  } catch {
    queueMicrotask(fail);
  }
  return cancel;
}
