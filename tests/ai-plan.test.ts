import { test } from "node:test";
import assert from "node:assert/strict";
import { Go } from "../src/engine";
import {
  analysisKey,
  AdviceCache,
  EnginePool,
  presets,
  covers,
} from "../src/ai-plan";
import { assess } from "../src/move-check";

test("reuse is bounded by model family and depth", () => {
  assert.ok(covers(presets.pro.lesson, presets.smooth.points));
  assert.ok(!covers(presets.balanced.points, presets.balanced.lesson));
  assert.ok(!covers(presets.smooth.lesson, presets.pro.lesson));
  assert.ok(!covers({ level: "rave", depth: "deep" }, presets.smooth.lesson));
});
test("position cache separates passes, comparisons, komi and setup, capped at 16", () => {
  const g = new Go(9),
    profile = presets.smooth.lesson;
  const key = () => analysisKey(g, 7.5, profile);
  const first = key();
  assert.notEqual(first, analysisKey(g, 6.5, profile));
  assert.notEqual(first, analysisKey(g, 7.5, profile, null));
  assert.notEqual(first, analysisKey(g, 7.5, presets.pro.lesson));
  g.play(null);
  g.play(null);
  assert.notEqual(key(), first);
  g.undo();
  g.undo();
  assert.equal(key(), first);
  g.board[3] = 1;
  assert.notEqual(key(), first);
  const cache = new AdviceCache();
  for (let i = 0; i < 17; i++) cache.put(String(i), { engine: "b6", move: i });
  assert.equal(cache.get("0"), undefined);
  assert.equal(cache.get("1")?.move, 1);
  cache.put("failed", { engine: "rave", move: 4, warning: "offline" });
  assert.equal(cache.get("failed"), undefined);
});
test("pool reuses the right network, evicts oldest and isolates b20", (t) => {
  Object.defineProperty(globalThis, "document", {
    value: { hidden: false },
    configurable: true,
  });
  t.after(() => Reflect.deleteProperty(globalThis, "document"));
  const stopped = new Set<Worker>();
  const pool = new EnginePool(
    () =>
      ({
        terminate() {
          stopped.add(this as Worker);
        },
      }) as Worker,
  );
  t.after(() => pool.clear());
  const first = pool.take("b6");
  pool.release(first);
  const second = pool.take("b10");
  pool.release(second);
  assert.equal(pool.take("b6"), first);
  pool.release(first);
  const third = pool.take("b15");
  pool.release(third);
  assert.ok(stopped.has(second));
  assert.ok(!stopped.has(first));
  const deep = pool.take("b20");
  assert.ok(stopped.has(first) && stopped.has(third));
  pool.release(deep);
  pool.take("b6");
  assert.ok(stopped.has(deep));
});
test("guard compares lead loss in points, declines downgraded or uncertain estimates", () => {
  const advice = { engine: "b6", move: 40, difference: 7.9 } as const;
  assert.equal(assess("smart", advice, 9, 0), "");
  assert.equal(assess("strict", advice, 9, 0), null);
  assert.match(
    assess("smart", { ...advice, difference: 8 }, 9, 0)!,
    /E5.*8 目/,
  );
  assert.match(
    assess("strict", { ...advice, engine: "b10", difference: 4 }, 9, 0)!,
    /4 目/,
  );
  assert.equal(assess("smart", { engine: "b6", move: 40 }, 9, 40), "");
  assert.equal(assess("smart", { engine: "b6", move: 40 }, 9, 0), null);
});
