import { test } from "node:test";
import assert from "node:assert/strict";
import { Go, analyzeMove } from "../src/engine";
import { restorePosition } from "../src/position";
import { immediateRisk, moveTerm } from "../src/move-guidance";

function check(g: Go, i: number) {
  const after = restorePosition(g);
  assert.equal(after.play(i), null);
  const a = analyzeMove(g, i);
  return { term: moveTerm(g, i, a), risk: immediateRisk(g, i, after, a) };
}
test("warns about immediate legal captures and a missed escape", () => {
  const g = new Go(9);
  for (const i of [40, 1]) g.play(i);
  assert.equal(check(g, 0).risk?.reply, 9);
  assert.equal(check(g, 30).risk, undefined);
  g.play(0);
  assert.equal(check(g, 9).term, "提子");
  const corner = new Go(9);
  corner.play(0);
  corner.play(1);
  assert.equal(check(corner, 40).risk?.reply, 9);
  assert.equal(check(corner, 9).risk, undefined);
});
test("names proven outcomes and avoids guessing at isolated points", () => {
  const g = new Go(19);
  assert.equal(check(g, 60).term, "星位");
  assert.equal(check(g, 40).term, "三三");
  assert.equal(check(g, 41).term, "小目");
  assert.equal(check(g, 180).term, "天元");
  assert.equal(check(g, 90).term, "");
  const h = new Go(9);
  h.play(0);
  assert.equal(check(h, 1).term, "打吃");
  const d = new Go(9);
  d.board[9] = d.board[11] = 2;
  d.board[0] = d.board[2] = d.board[12] = 1;
  assert.equal(check(d, 10).term, "双打吃");
});
test("clear approach shapes and one group with multiple stones", () => {
  const g = new Go(9);
  g.play(40);
  g.play(0);
  assert.equal(check(g, 50).term, "尖");
  assert.equal(check(g, 42).term, "一间跳");
  assert.equal(check(g, 51).term, "小飞");
  const h = new Go(9);
  h.board[0] = h.board[1] = 2;
  h.board[2] = 1;
  assert.equal(check(h, 9).term, "打吃");
});
