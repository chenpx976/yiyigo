import { test } from "node:test";
import assert from "node:assert/strict";
import { Go } from "../src/engine";
import { search, type Depth, type Network } from "../src/kata";

async function playouts(engine: Network, depth?: Depth, advance = () => {}) {
  const game = new Go(9);
  let evaluations = 0;
  const result = await search(
    game,
    async () => {
      advance();
      evaluations++;
      return { policy: new Float32Array(82), lead: 0, win: 0.5 };
    },
    engine,
    7.5,
    undefined,
    depth,
  );
  assert.equal(result.engine, engine);
  assert.equal(game.play(result.move), null);
  return evaluations - 1;
}

test("quick and deep vary work per model, default keeps standard search", async (t) => {
  t.mock.method(performance, "now", () => 0);
  for (const engine of ["b6", "b10", "b15"] as const) {
    const standard = await playouts(engine);
    assert.equal(standard, { b6: 4, b10: 24, b15: 32 }[engine]);
    assert.equal(await playouts(engine, "standard"), standard);
    assert.ok((await playouts(engine, "quick")) < standard);
    assert.ok((await playouts(engine, "deep")) > standard);
  }
});

test("slow devices finish the current playout when the time limit expires", async (t) => {
  let now = 0;
  t.mock.method(performance, "now", () => now);
  assert.equal(
    await playouts("b15", "deep", () => {
      now += 2100;
    }),
    2,
  );
});

import { metrics } from "../src/engine-metrics";
test("throughput excludes warmup and root evaluation and uses actual visits", async (t) => {
  let now = 0;
  t.mock.method(performance, "now", () => now);
  const result = await search(
    new Go(),
    async (g) => {
      now += g.history.length ? 25 : 400;
      return {
        policy: new Float32Array(82),
        win: g.turn === 1 ? 0.6 : 0.2,
        lead: g.turn === 1 ? 4 : -1,
      };
    },
    "b15",
    7.5,
    undefined,
    "quick",
    undefined,
    true,
  );
  assert.equal(result.searchMs, 200);
  assert.equal(result.win, 0.2);
  assert.equal(result.lead, -1);
  result.timing = {
    size: 9,
    depth: "quick",
    thinkMs: now,
    loadMs: 1560,
    reused: false,
  };
  assert.deepEqual(metrics(result, 2)?.values, ["600 ms", "8", "40.0"]);
  assert.equal(metrics({ ...result, searchMs: 0 }, 2)?.values[2], "—");
});
