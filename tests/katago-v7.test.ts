import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Go } from "../src/engine";
import { features } from "../src/kata";
import { analyzeEyes } from "../src/eye-shapes";
import { benson } from "../src/benson";
import { areaTotals } from "../src/benson";
import { ladderAttack } from "../src/ladder";
import { countLiberties, responsePlan } from "../src/coach";

type Fixture = {
  id: string;
  n: number;
  black: number[];
  white: number[];
  moves: (number | null)[];
  komi: number;
  input: { ones: number[]; rules: number[] };
};
const cases: Fixture[] = JSON.parse(
  readFileSync(new URL("./reference/katago-v7.json", import.meta.url), "utf8"),
).cases;
function setup({ n, black, white, moves }: Fixture) {
  const g = new Go(n);
  for (const p of black) g.board[p] = 1;
  for (const p of white) g.board[p] = 2;
  for (const p of moves) assert.equal(g.play(p), null);
  return g;
}
for (const c of cases)
  test("native V7 planes and globals: " + c.id, () => {
    const g = setup(c),
      saved = JSON.stringify(g);
    const { board, rules } = features(g, c.komi);
    const expected = new Float32Array(board.length);
    for (const p of c.input.ones) expected[p] = 1;
    assert.deepEqual(rules, Float32Array.from(c.input.rules));
    const differences = [];
    for (let i = 0; i < board.length; i++)
      if (board[i] !== expected[i])
        differences.push([
          Math.floor(i / g.board.length),
          i % g.board.length,
          board[i],
          expected[i],
        ]);
    assert.deepEqual(differences, []);
    assert.equal(JSON.stringify(g), saved);
  });
test("two vital regions survive a throw-in, opening a boundary removes the proof", () => {
  const g = setup(cases.find((c) => c.id === "benson")!);
  assert.equal(benson(g).area[3], 1);
  assert.equal(analyzeEyes(g, 1)?.alive, true);
  assert.equal(analyzeEyes(g, 3)?.alive, false);
  g.board[9] = 0;
  assert.equal(analyzeEyes(g, 1)?.alive, false);
  assert.equal(benson(g).area[3], 2);
});
test("a ladder breaker changes the attack; modifying the same board invalidates cached readings", () => {
  const g = setup(cases.find((c) => c.id === "ladder")!);
  const at = (plane: number, p: number) =>
    features(g, 7.5).board[plane * 361 + p];
  assert.equal(at(14, 40), 1);
  assert.equal(at(17, 41), 1);
  g.board[140] = 2;
  assert.equal(at(14, 40), 0);
  assert.equal(at(17, 41), 0);
});

test("area estimate accounts for a trapped intruder without removing it", () => {
  const g = setup(cases.find((c) => c.id === "benson")!);
  const before = JSON.stringify(g);
  assert.match(analyzeEyes(g, 3)!.note, /对方已活/);
  const totals = areaTotals(g, 7.5);
  assert.equal(totals[2], 8.5);
  assert.equal(totals[1], g.score(7.5)[1] + 2);
  assert.equal(JSON.stringify(g), before);
});
test("coach points out the working ladder only on the correct turn", () => {
  const g = new Go(19);
  for (const p of [21, 39, 58]) g.board[p] = 1;
  assert.equal(g.play(40, 2), null);
  assert.equal(ladderAttack(g, 40), 41);
  assert.match(countLiberties(g, 40), /征子.*D17/);
  assert.equal(responsePlan(g).point, 41);
  assert.match(responsePlan(g).text, /征子/);
  g.turn = 2;
  assert.equal(ladderAttack(g, 40), undefined);
  g.turn = 1;
  g.board[140] = 2;
  assert.doesNotMatch(countLiberties(g, 40), /有征子机会/);
});
test("invalid alternating history limits earlier ladder planes; komi is clipped", () => {
  const g = setup(cases.find((c) => c.id === "ladder")!);
  assert.equal(g.play(140, 2), null);
  assert.equal(g.play(150, 2), null);
  const f = features(g, 1000);
  assert.equal(f.rules[5], Math.fround(-(361 + 20) / 20));
  assert.equal(f.board[15 * 361 + 40], 0);
  assert.equal(f.board[16 * 361 + 40], 0);
});
