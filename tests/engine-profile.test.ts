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
