import loader from "../node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.mjs?url";
import * as ort from "onnxruntime-web/wasm";
import runtime from "../node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.wasm?url";
import { chooseMove, restorePosition } from "./position";
import type { PositionData } from "./position";
import { features, search } from "./kata";
import type { Level, Advice } from "./kata";
import type { Go } from "./engine";

ort.env.wasm.numThreads = 1;
ort.env.wasm.wasmPaths = {
  mjs: new URL(loader, self.location.href).href,
  wasm: new URL(runtime, self.location.href).href,
};
let cached: { model: string; session: ort.InferenceSession } | undefined;

async function load(model: string, base: string) {
  if (cached?.model === model) return cached.session;
  const response = await fetch(new URL("ai/g170-" + model + "-v1.onnx", base), {
    signal: AbortSignal.timeout(12000),
  });
  if (!response.ok) throw Error("模型请求失败 HTTP " + response.status + " " + response.statusText);
  const session = await ort.InferenceSession.create(
    await response.arrayBuffer(),
    {
      executionProviders: ["wasm"],
    },
  );
  await cached?.session.release();
  cached = { model, session };
  return session;
}

async function recommend(
  game: Go,
  level: Level,
  base: string,
  komi: number,
  played?: number | null,
): Promise<Advice> {
  const models =
    level === "b10"
      ? (["b10", "b6"] as const)
      : level === "b6"
        ? (["b6"] as const)
        : [];
  const errors: string[] = [];
  for (const model of models) {
    try {
      const session = await load(model, base);
      const result = await search(
        game,
        async (g) => {
          const { board, rules } = features(g, komi);
          const x = g.n - 14;
          const scalar = (v: number) => new ort.Tensor("float32", [v], [1]);
          const out = await session.run({
            board: new ort.Tensor("float32", board, [1, 22, g.n, g.n]),
            rules: new ort.Tensor("float32", rules, [1, 19]),
            size: scalar(x / 10),
            quadratic: scalar((x * x) / 100 - 0.1),
          });
          const win = Number(out.win.data[0]),
            lead = Number(out.score.data[0]) * 20;
          const policy = out.policy.data as Float32Array;
          if (!Number.isFinite(win + lead) || !policy.every(Number.isFinite))
            throw Error("模型输出异常");
          return { policy, win, lead };
        },
        model,
        komi,
        played,
      );
      return { ...result, warning: errors.join("\n") };
    } catch (e) {
      errors.push("KataGo " + model + " · " + String(e));
      console.warn("KataGo", model, String(e));
    }
  }
  return { move: chooseMove(game), engine: "local", warning: errors.join("\n") };
}

interface Request {
  id: number;
  position: PositionData;
  level?: Level;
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
    );
    self.postMessage({ id, ...advice });
  } catch (error) {
    self.postMessage({ id, error: String(error) });
  }
};
