import { test } from "node:test";
import assert from "node:assert/strict";
import { adaptiveBudget } from "../src/search-budget";
import { Go } from "../src/engine";
import { search } from "../src/kata";
import { metrics } from "../src/engine-metrics";

test("adaptive search uses current leaf speed without extra probes or root latency", async (t) => {
  let clock = 0;
  t.mock.method(performance, "now", () => clock);
  async function simulate(ms: number, root: number) {
    let calls = 0;
    const run = async (games: Go[]) =>
      games.map((g) => {
        clock += g.history.length ? ms : root;
        calls++;
        return { policy: new Float32Array(82), win: 0.5, lead: 0 };
      });
    const result = await search(
      new Go(),
      async (g) => (await run([g]))[0],
      "b10",
      7.5,
      undefined,
      "standard",
      { size: 4, run },
      true,
      "adaptive",
    );
    assert.equal(calls, result.visits! + 1);
    assert.equal(result.searchMs, ms * result.visits!);
    assert.equal(result.budget?.visits, result.visits);
    return result;
  }
  const fast = await simulate(2, 10000);
  assert.equal(fast.visits, 36);
  assert.equal((await simulate(2, 1)).visits, fast.visits);
  const slow = await simulate(40, 1);
  assert.equal(slow.visits, 12);
  assert.equal((await simulate(250, 1)).visits, 4);
  slow.timing = {
    size: 9,
    depth: "standard",
    loadMs: 0,
    thinkMs: 481,
    reused: true,
  };
  assert.match(metrics(slow, 1)!.info, /动态预算 12 次/);
});
test("slowdown reduces the target, terminal-only batches and invalid samples cannot inflate it", () => {
  const controller = adaptiveBudget(
    { visits: 128, ms: 3200 },
    "b20",
    "standard",
    true,
  );
  controller.update(8, 8, 32);
  assert.equal(controller.budget.visits, 192);
  controller.update(16, 8, 400);
  const reduced = controller.budget.visits;
  assert.ok(reduced < 128 && reduced >= 16);
  controller.update(24, 0, 1);
  controller.update(32, 8, 0);
  controller.update(40, 8, NaN);
  assert.equal(controller.budget.visits, reduced);
  controller.update(48, 8, 32);
  assert.ok(controller.budget.visits > reduced);
});
test("quick, b6 and b20 deep keep their visit ceilings on fast hardware", () => {
  for (const [model, depth, visits] of [
    ["b10", "quick", 6],
    ["b6", "standard", 4],
    ["b20", "deep", 512],
  ] as const) {
    const controller = adaptiveBudget({ visits, ms: 1000 }, model, depth, true);
    controller.update(2, 2, 1);
    assert.equal(controller.budget.visits, visits);
    assert.ok(controller.budget.ms <= 800);
  }
});

test("automatic explanations cannot spend more visits than the standard preset", () => {
  const lesson = adaptiveBudget(
    { visits: 24, ms: 850 },
    "b10",
    "standard",
    false,
  );
  lesson.update(8, 8, 5);
  assert.equal(lesson.budget.visits, 24);
});
