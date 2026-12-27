import { test } from "node:test";
import assert from "node:assert/strict";
import { Go } from "../src/engine";
import { pairCommentary, latestPair } from "../src/coach";

test("short commentary keeps real move numbers and passes without changing play", () => {
  const g = new Go();
  assert.deepEqual(latestPair(g), []);
  g.play(0);
  assert.deepEqual(latestPair(g), [0]);
  g.play(1);
  g.play(null);
  g.play(9);
  const snapshot = JSON.stringify(g);
  assert.deepEqual(latestPair(g), [2, 3]);
  assert.match(
    pairCommentary(g),
    /^第 3 手 · 黑棋停一手。\n第 4 手 · 白.*提掉1子/,
  );
  assert.equal(JSON.stringify(g), snapshot);
  g.undo();
  assert.deepEqual(latestPair(g), [1, 2]);
});
test("short commentary selects one per color in non-alternating records", () => {
  const g = new Go();
  g.play(0);
  g.play(8);
  g.turn = 2;
  g.play(40);
  assert.deepEqual(latestPair(g), [0, 2]);
  assert.doesNotMatch(pairCommentary(g), /第 2 手/);
});

test("a distant reply explains the change of direction", () => {
  const g = new Go(19);
  g.play(15 * 19 + 15);
  g.play(3 * 19 + 3);
  assert.match(pairCommentary(g), /转到左上角/);
});
