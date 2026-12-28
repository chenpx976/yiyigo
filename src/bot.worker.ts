import { analysisKey } from "./ai-plan";
import { rave } from "./rave";
import type { Estimate } from "./kata";
import * as ort from "onnxruntime-web/webgpu";
import runtime from "../node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.jsep.wasm?url";
import { chooseMove, restorePosition } from "./position";
import type { PositionData } from "./position";
import { features, search } from "./kata";
import type { Level, Advice, Network, Depth } from "./kata";
import type { Go } from "./engine";

ort.env.wasm.numThreads = 1;
// Use the factory embedded in the WebGPU bundle. Avoid dynamic worker imports
// and streaming compilation of cached responses on mobile Safari.
declare const __ENGINE_BYTES__: Record<string, number>;
class CoreError extends Error {}
let initialized = false;
async function engineFile(base: string, url: URL, timeout: number) {
  try {
    const cached = await caches.match(url, {
      cacheName: "yiyigo:" + base + ":engine-v1",
      ignoreVary: true,
    });
    if (cached) return cached;
  } catch {
    /* Offline storage can be unavailable in private browsing. */
  }
  return fetch(url, { signal: AbortSignal.timeout(timeout) });
}
async function prepareCore(base: string) {
  if (initialized) return;
  try {
    const res = await engineFile(
      base,
      new URL(runtime, self.location.href),
      45000,
    );
    if (!res.ok) throw Error("HTTP " + res.status);
    const bytes = new Uint8Array(await res.arrayBuffer());
    if (
      bytes.length !== __ENGINE_BYTES__.runtime ||
      new DataView(bytes.buffer).getUint32(0) !== 0x0061736d
    )
      throw Error("计算核心文件不完整，请重试下载");
    ort.env.wasm.wasmBinary = bytes;
  } catch (e) {
    throw new CoreError("计算核心加载失败 · " + String(e));
  }
}
const networks: Record<Level, Network[]> = {
  local: [],
  rave: [],
  b6: ["b6"],
  b10: ["b10", "b6"],
  b15: ["b15", "b10", "b6"],
  b20: ["b20", "b15", "b10", "b6"],
};
type Session = {
  model: Network;
  session: ort.InferenceSession;
  backend: "WebGPU" | "WASM";
};
let cached: Session | undefined;
let gpuFailure = "";

async function load(
  model: Network,
  base: string,
  timeout: number,
): Promise<Session> {
  if (cached?.model === model) return cached;
  await prepareCore(base);
  const response = await engineFile(
    base,
    new URL("ai/g170-" + model + "-v2.onnx", base),
    timeout,
  );
  if (!response.ok)
    throw Error(
      "模型请求失败 HTTP " + response.status + " " + response.statusText,
    );
  await cached?.session.release();
  cached = undefined;
  const bytes = await response.arrayBuffer();
  let firstFailure: unknown;
  if (!gpuFailure && "gpu" in navigator) {
    try {
      const gpu = navigator.gpu as {
        requestAdapter(): Promise<{ isFallbackAdapter?: boolean } | null>;
      };
      const adapter = await gpu.requestAdapter();
      if (adapter && !adapter.isFallbackAdapter) {
        const session = await ort.InferenceSession.create(bytes, {
          executionProviders: ["webgpu"],
        });
        return (cached = { model, session, backend: "WebGPU" });
      }
    } catch (e) {
      firstFailure = e;
      gpuFailure = "WebGPU 初始化失败 · " + String(e);
      console.warn("WebGPU 初始化失败", e);
    }
  }
  try {
    const session = await ort.InferenceSession.create(bytes, {
      executionProviders: ["wasm"],
    });
    return (cached = { model, session, backend: "WASM" });
  } catch (e) {
    if (
      /previous call|no available backend|initWasm|initializeWebAssembly/i.test(
        String(e),
      )
    )
      throw new CoreError("计算核心初始化失败 · " + String(firstFailure ?? e));
    throw e;
  }
}

async function evaluate(
  session: ort.InferenceSession,
  games: Go[],
  komi: number,
): Promise<Estimate[]> {
  const n = games[0].n,
    area = n * n,
    b = games.length,
    x = n - 14;
  const board = new Float32Array(b * 22 * area),
    rules = new Float32Array(b * 19);
  games.forEach((g, i) => {
    features(
      g,
      komi,
      board.subarray(i * 22 * area, (i + 1) * 22 * area),
      rules.subarray(i * 19, (i + 1) * 19),
    );
  });
  const scalar = (v: number) => new ort.Tensor("float32", [v], [1]);
  const out = await session.run({
    board: new ort.Tensor("float32", board, [b, 22, n, n]),
    rules: new ort.Tensor("float32", rules, [b, 19]),
    size: scalar(x / 10),
    quadratic: scalar((x * x) / 100 - 0.1),
  });
  return games.map((g, i) => {
    // g170 v8: [self-play score, stdev, lead, variance time].
    // Positional superko + area scoring excludes the no-result class.
    const w = Number(out.win.data[3 * i]),
      l = Number(out.win.data[3 * i + 1]);
    const win = w / (w + l),
      loss = l / (w + l),
      lead = Number(out.score.data[4 * i + 2]) * 20;
    const policy = (out.policy.data as Float32Array).slice(
      i * (area + 1),
      (i + 1) * (area + 1),
    );
    const ownership = (out.ownership.data as Float32Array).slice(
      i * area,
      (i + 1) * area,
    );
    if (
      !Number.isFinite(win + loss + lead) ||
      !policy.every(Number.isFinite) ||
      ownership.length !== area ||
      !ownership.every(Number.isFinite)
    )
      throw Error("模型输出异常");
    // KataGo evaluates from the side to move. Always send Black-positive maps.
    if (g.turn === 2) for (let j = 0; j < area; j++) ownership[j] *= -1;
    return { policy, win, loss, lead, ownership };
  });
}

// Last searched position in this worker. The guard compares the two child
// evaluations from the same network, even if the original search was deeper.
let baseline: { key: string; move: number | null; lead: number } | undefined;
async function recommend(
  game: Go,
  level: Level,
  base: string,
  komi: number,
  played?: number | null,
  depth?: Depth,
  bot = false,
  guard = false,
  temporary = false,
): Promise<Advice> {
  let loadMs = 0;
  const measure = (
    result: Advice,
    start: number,
    reused = false,
    actualDepth = depth ?? "standard",
  ): Advice => ({
    ...result,
    timing: {
      thinkMs: performance.now() - start,
      loadMs,
      size: game.n,
      depth: actualDepth,
      reused,
    },
  });
  const local = (fallback: boolean) => {
    const start = performance.now();
    const mode = fallback ? "quick" : (depth ?? "standard");
    return measure(
      level === "local"
        ? { move: chooseMove(game), engine: level }
        : rave(game, mode, komi),
      start,
      false,
      mode,
    );
  };
  if (level === "local" || level === "rave") return local(false);
  const models = guard ? [level] : networks[level];
  const deadline =
    performance.now() +
    (level === "b20"
      ? 110000
      : level === "b15"
        ? 55000
        : temporary
          ? 55000
          : 24000);
  const errors: string[] = [];
  for (const [i, model] of models.entries()) {
    const reserve = 4000 * (models.length - i - 1);
    const limit =
      model === "b20"
        ? 85000
        : model === "b15"
          ? 35000
          : temporary && model === "b10"
            ? 40000
            : 12000;
    try {
      for (;;) {
        const remaining = Math.floor(deadline - performance.now()) - reserve;
        const reused = cached?.model === model;
        const loadStart = performance.now();
        const { session, backend } = await load(
          model,
          base,
          Math.max(0, Math.min(limit, remaining)),
        ).finally(() => {
          loadMs += performance.now() - loadStart;
        });
        initialized = true;
        ort.env.wasm.wasmBinary = undefined;
        const run = (games: Go[]) => evaluate(session, games, komi);
        try {
          const batch = {
            size: backend === "WebGPU" ? (game.n === 19 ? 4 : 8) : 2,
            run,
          };
          const start = performance.now();
          const key = bot
            ? ""
            : analysisKey(game, komi, { level: model, depth: "quick" });
          if (guard && baseline?.key === key && played !== undefined) {
            const { move, lead } = baseline;
            if (move === played)
              return { engine: model, move, difference: 0, backend };
            const actual = restorePosition(game);
            if (!actual.play(played) && !actual.ended) {
              const [reply] = await run([actual]);
              return {
                engine: model,
                move,
                difference: lead + reply.lead,
                backend,
              };
            }
          }
          const result = await search(
            game,
            async (g) => (await run([g]))[0],
            model,
            komi,
            played,
            depth,
            batch,
            bot,
            "adaptive",
          );
          if (!bot && result.bestLead !== undefined)
            baseline = { key, move: result.move, lead: result.bestLead };
          return {
            ...measure(result, start, reused),
            backend,
            backendNote:
              backend === "WASM"
                ? gpuFailure ||
                  ("gpu" in navigator
                    ? "未获得可用的 WebGPU 设备。"
                    : "当前浏览器没有提供 WebGPU。")
                : undefined,
            warning: errors.join("\n"),
          };
        } catch (e) {
          if (backend !== "WebGPU") throw e;
          gpuFailure = "WebGPU 推理中断 · " + String(e);
          cached = undefined;
          await session.release().catch(() => {});
          console.warn("WebGPU 推理中断，改用 WASM", e);
        }
      }
    } catch (e) {
      errors.push("KataGo " + model + " · " + String(e));
      // The ORT factory remembers failed initialization for the worker lifetime.
      if (e instanceof CoreError) break;
    }
  }
  if (guard) throw Error(errors.join("\n"));
  return { ...local(true), warning: errors.join("\n") };
}

interface Request {
  id: number;
  bot?: boolean;
  guard?: boolean;
  temporary?: boolean;
  position: PositionData;
  level?: Level;
  depth?: Depth;
  base: string;
  komi?: number;
  played?: number | null;
}
self.onmessage = async ({ data }: MessageEvent<Request>) => {
  const { id, position, level = "local", base, komi = 7.5 } = data;
  try {
    const advice = await recommend(
      restorePosition(position),
      level,
      base,
      komi,
      data.played,
      data.depth,
      data.bot,
      data.guard,
      data.temporary,
    );
    self.postMessage({ id, ...advice });
  } catch (error) {
    self.postMessage({ id, error: String(error) });
  }
};
