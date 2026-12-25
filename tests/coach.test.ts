import { test } from "node:test";
import assert from "node:assert/strict";
import { Go } from "../src/engine";
import {
  beforeMove,
  commentary,
  countLiberties,
  danger,
  explain,
  highlights,
} from "../src/coach";
import { features, search } from "../src/kata";

function position() {
  const g = new Go(9);
  for (const move of [40, 39, 0, 31, 8, 41]) assert.equal(g.play(move), null);
  return g;
}
test("coach explains a rescue and the missed alternative without mutating play", () => {
  const g = position(),
    snapshot = JSON.stringify(g);
  assert.match(countLiberties(g, 40), /1 口气.*E4/);
  assert.equal(danger(g)[0].anchor, 40);
  assert.match(explain(g, 49), /救出.*3 口气/);
  assert.equal(JSON.stringify(g), snapshot);
  g.play(60);
  g.play(49);
  assert.match(commentary(g, 7), /提掉 1 子/);
  assert.equal(highlights(g, true)[0].index, 6);
  assert.equal(highlights(g, true)[0].course, 31);
  const trial = beforeMove(g, 6);
  trial.play(49);
  assert.equal(trial.group(40).liberties.size, 3);
  assert.equal(g.board[40], 0);
  assert.equal(g.history.length, 8);
});
test("network input respects colour, turns, passes, liberties and board orientation", () => {
  const g = position();
  const first = features(g, 7.5);
  assert.equal(first.board[81 + 40], 1);
  assert.equal(first.board[3 * 81 + 40], 1);
  assert.equal(first.board[9 * 81 + 41], 1);
  assert.equal(first.rules[5], -0.375);
  g.play(null);
  const next = features(g, 7.5);
  assert.equal(next.board[2 * 81 + 40], 1);
  assert.equal(next.rules[0], 1);
  assert.equal(next.rules[14], 1);
  assert.equal(next.rules[5], 0.375);
});
test("search ignores occupied and suicidal top moves and compares from player's perspective", async () => {
  const g = new Go(9);
  g.board[1] = g.board[9] = 2;
  const snapshot = JSON.stringify(g);
  const result = await search(
    g,
    async (p) => {
      const policy = new Float32Array(82);
      policy[1] = 12;
      policy[0] = 11;
      policy[40] = 10;
      policy[41] = 9;
      return { policy, win: 0.5, lead: p.board[40] === 1 ? -6 : 2 };
    },
    "b6",
    7.5,
    60,
  );
  assert.equal(result.move, 40);
  assert.equal(result.difference, 8);
  assert.equal(JSON.stringify(g), snapshot);
  assert.match(explain(g, 0), /禁入点/);
});
test("ladder planes separate escapes from a trapped corner and preserve the input", () => {
  const g = position();
  assert.equal(features(g, 7.5).board[14 * 81 + 40], 0);
  const corner = new Go(9);
  corner.board[0] = 1;
  for (const i of [1, 10, 18]) corner.board[i] = 2;
  const saved = JSON.stringify(corner);
  const encoded = features(corner, 7.5);
  assert.equal(encoded.board[14 * 81], 1);
  assert.equal(JSON.stringify(corner), saved);
});
