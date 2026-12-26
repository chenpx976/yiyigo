import { test } from "node:test";
import assert from "node:assert/strict";
import { Go } from "../src/engine";
import { rave } from "../src/rave";
import { territoryLesson } from "../src/territory";
import { search } from "../src/kata";

test("RAVE keeps legal, reversible lines and respects simulation caps", (t) => {
  t.mock.method(performance, "now", () => 0);
  let seed = 37;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (const [depth, count] of [
    ["quick", 64],
    ["standard", 300],
  ] as const) {
    const game = new Go(9);
    for (const i of [40, 39, 0, 31, 8, 41]) game.play(i);
    const original = JSON.stringify(game);
    const result = rave(game, depth, 7.5, random);
    assert.equal(result.visits, count);
    assert.equal(result.engine, "rave");
    assert.equal(result.suggestion?.ratings[0].score, 100);
    assert.equal(result.suggestion?.moves[0], result.move);
    assert.equal(JSON.stringify(game), original);
    for (const i of result.suggestion!.moves) assert.equal(game.play(i), null);
  }
});
test("territory groups adjacent swings, ignores occupied points and separates opposing shifts", () => {
  const g = new Go();
  g.play(40);
  const before = new Float32Array(81),
    after = before.slice();
  after[40] = 1;
  after[39] = -0.72;
  after[38] = -0.53;
  after[37] = 0.62;
  after[0] = -0.32;
  const lesson = territoryLesson(g, { before, after });
  assert.deepEqual([...lesson.changed], [39, 38]);
  assert.match(lesson.text, /白棋/);
  assert.equal(territoryLesson(g, { before, after: before }).changed.size, 0);
});
test("batched search reserves distinct leaves and returns the before and after of the right move", async (t) => {
  t.mock.method(performance, "now", () => 0);
  const g = new Go(9);
  g.play(40);
  const evaluate = async (pos: Go) => ({
    win: 0.5,
    lead: 0,
    policy: new Float32Array(82),
    ownership: new Float32Array(81).fill(pos.history.length / 10),
  });
  const run = async (games: Go[]) => {
    const paths = new Set(
      games.map((g) => g.history.map((h) => h.move).join(",")),
    );
    assert.equal(paths.size, games.length);
    return Promise.all(games.map(evaluate));
  };
  for (const bot of [true, false]) {
    const result = await search(
      g,
      evaluate,
      "b20",
      7.5,
      undefined,
      "quick",
      { run, size: 8 },
      bot,
    );
    assert.equal(result.visits, 24);
    assert.equal(result.batchSize, 8);
    assert.equal(result.territory?.before?.[0], Math.fround(bot ? 0.1 : 0));
    assert.equal(result.territory?.after[0], Math.fround(bot ? 0.2 : 0.1));
    assert.equal(g.history.length, 1);
  }
});

test("territory connects recent stones with the boundary and distinguishes a loss from a gain", () => {
  const g = new Go();
  for (const i of [39, 0, 41, 8, 40]) assert.equal(g.play(i), null);
  const before = new Float32Array(81),
    after = before.slice();
  before[31] = -0.8;
  after[31] = 0.15;
  const result = territoryLesson(g, { before, after });
  assert.match(result.text, /前面黑棋下在 F5/);
  assert.match(result.text, /连成一块/);
  assert.match(result.text, /白棋原本占优的空点少了 1 个/);
  assert.doesNotMatch(result.text, /能围住/);
  assert.equal(g.history.length, 5);
  after[31] = 0.7;
  assert.match(territoryLesson(g, { before, after }).text, /更偏向黑棋/);
});
