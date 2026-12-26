import { test } from "node:test";
import assert from "node:assert/strict";
import { Go } from "../src/engine";
import {
  beforeMove,
  commentary,
  turnLesson,
  responsePlan,
  observation,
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

test("the mobile game explains successive moves with reasons grounded in the exchange", () => {
  const g = new Go(9);
  const line = [40, 42, 20, 30, 60, 23, 24, 32, 56, 29, 21];
  const notes: string[] = [];
  for (let i = 0; i < 10; i++) {
    assert.equal(g.play(line[i]), null);
    if (g.turn === 1) {
      const before = JSON.stringify(g);
      const { text, plan } = turnLesson(g, true, line[i + 1]);
      assert.equal(plan.point, line[i + 1]);
      assert.equal(JSON.stringify(g), before);
      notes.push(text);
    }
  }
  assert.match(notes[0], /E5.*F5.*限制.*\n.*C7.*左上角/);
  assert.match(notes[1], /C7 和 E5.*靠拢/);
  assert.match(notes[2], /D6.*右上角.*\n.*G7.*F7.*4 气减到 3/);
  assert.match(notes[3], /G7.*F7.*3 气增到 5 气/);
  assert.match(notes[4], /D6.*C7.*4 气减到 3 气/);
  assert.doesNotMatch(notes.join(""), /借两条边|沿边发展|落下后这块棋/);
  assert.match(observation(g), /C6.*C7/);
  assert.equal(commentary(g, 1), notes[0].split("\n")[1]);
});
test("atari plans verify the escape and the consequences of ignoring the threat", () => {
  const g = position();
  const { text, plan } = turnLesson(g, true, 60);
  assert.match(text, /D5、E6.*E5.*只剩 E4.*\n.*E4.*3 口气/);
  assert.equal(plan.point, 49);
  assert.equal(plan.threat, 49);
  const trial = beforeMove(g, 5);
  trial.play(41);
  trial.play(null);
  assert.equal(trial.play(plan.threat!), null);
  assert.equal(trial.board[40], 0);
  assert.equal(g.board[40], 1);
  assert.equal(responsePlan(new Go(9)).point, undefined);
});
test("a countercapture can save stones even when a simple extension is illegal", () => {
  const g = new Go(9);
  // Black C7 cannot extend at C6. White C8 has only C9.
  for (const p of [20, 10, 12]) g.board[p] = 1;
  for (const p of [11, 19, 21, 28, 30, 38]) g.board[p] = 2;
  g.play(null, 2);
  assert.match(explain(g, 29), /禁入点/);
  const plan = responsePlan(g);
  assert.equal(plan.point, 2);
  assert.match(plan.text, /反提/);
  assert.equal(g.play(plan.point), null);
  assert.equal(g.group(20).liberties.size, 2);
});
test("a reply can block one route without claiming a cut", () => {
  const g = new Go(9);
  for (const p of [40, 42, 20, 30, 60, 23]) assert.equal(g.play(p), null);
  assert.match(turnLesson(g, true, 31).text, /E6.*E5.*F7 和 D6.*一条路.*绕开/);
  assert.doesNotMatch(turnLesson(g, true, 40).text, /可试 E5/);
});

test("the next exchange does not keep replaying an unrelated old atari", () => {
  const g = position();
  assert.equal(responsePlan(g).point, 49);
  g.play(72);
  g.play(70);
  assert.equal(g.group(40).liberties.size, 1);
  assert.notEqual(responsePlan(g).point, 49);
  assert.equal(responsePlan(g, 49).point, 49);
});

test("recommendation grades and continuation belong to the same legal position", async () => {
  const g = position();
  const advice = await search(
    g,
    async (state) => {
      const policy = new Float32Array(82).fill(-8);
      policy[state.turn === 1 ? 49 : 50] = 4;
      policy[1] = 3;
      policy[2] = 2;
      return { policy, win: 0.5, lead: 0 };
    },
    "b6",
    7.5,
  );
  for (const line of [advice.suggestion, advice.response]) {
    assert.ok(line);
    assert.equal(line.ratings[0].point, line.moves[0]);
    assert.equal(line.ratings[0].score, 100);
    for (const { point, score } of line.ratings) {
      assert.equal(g.board[point], 0);
      assert.ok(score >= 0 && score <= 100 && Number.isInteger(score));
    }
    assert.equal(g.play(line.moves[0]), null);
  }
});
