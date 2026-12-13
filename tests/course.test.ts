import { guides, demoPosition } from "../src/lessons/guides";
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { parseSGF } from "../src/engine";
import { coord, groups, restorePosition } from "../src/position";
import {
  course,
  topics,
  order,
  readingLine,
  indexOfPoint,
  playKey,
  position,
  tokens,
} from "../src/lessons/course";

test("lesson catalog and original records agree", () => {
  assert.deepEqual(
    [...order].sort((a, b) => a - b),
    course.map((l) => l.id),
  );
  assert.deepEqual(
    course.filter((c) => c.match).map((c) => c.id),
    [6, 12, 18, 26],
  );
  for (const [id, file, length] of [
    [12, "mini-871010", 18],
    [18, "pro13-4", 18],
    [30, "alpha-lee-1", 89],
    [30, "mini-871031", 20],
  ] as const) {
    const k = parseSGF(readFileSync("public/games/" + file + ".sgf", "utf8"));
    const line = k.moves.slice(0, length).map((m) => coord(m.i!, k.n));
    if (length === 20) assert.deepEqual(line, readingLine);
    else
      assert.ok(
        course[id - 1].problems.some((p) => p.prefix === line.join(" ")),
        file,
      );
  }
});
for (const lesson of course) {
  test(lesson.title, () => {
    const guide = guides[lesson.id];
    assert.ok(guide.steps.length >= 3 && guide.steps.some((f) => f.move));
    for (const [i, frame] of guide.steps.entries()) {
      assert.ok(frame.text);
      const game = demoPosition(lesson, i);
      assert.ok(
        groups(game).every((g) => g.liberties.size > 0),
        frame.text,
      );
      if (i === guide.steps.length - 1)
        assert.notDeepEqual(
          game.board,
          position(lesson.n, lesson.problems[0]).board,
        );
      if (lesson.id === 1)
        assert.equal(game.board[indexOfPoint("C4", 9)], i < 5 ? 2 : 0);
      const marked = new Set<number>();
      for (const line of Object.values(frame.marks)) {
        for (const mark of tokens(line)) {
          const [key, label] = mark.split(":");
          const point = indexOfPoint(key, lesson.n);
          assert.ok(label && !marked.has(point), mark);
          marked.add(point);
        }
      }
      assert.ok(marked.size >= 1);
    }
    assert.ok(lesson.problems.length >= 3);
    assert.ok(lesson.problems.some((p) => !p.choices));
    for (const p of lesson.problems) {
      const start = position(lesson.n, p);
      assert.ok(
        groups(start).every((g) => g.liberties.size > 0),
        p.ask,
      );
      assert.ok(p.ask && p.hint && Object.keys(p.answers).length > 0);
      for (const key of new Set([
        ...Object.keys(p.answers),
        ...Object.keys(p.wrong ?? {}),
        ...Object.keys(p.reply ?? {}),
      ])) {
        const game = restorePosition(start);
        const msg = p.ask + " " + key;
        if (p.choices) {
          assert.ok(p.choices.includes(key), msg);
          continue;
        }
        if (p.kind === "point") {
          indexOfPoint(key, game.n);
          continue;
        }
        const error = playKey(game, key);
        if (p.kind === "illegal") {
          assert.ok(error, msg);
          assert.deepEqual(start.board, game.board);
          continue;
        }
        assert.equal(error, null, msg);
        for (const move of tokens(p.reply?.[key] ?? p.wrong?.[key]))
          assert.equal(playKey(game, move), null, msg + " " + move);
        if (lesson.id === 5 && key === "pass") {
          assert.ok(game.ended);
          assert.deepEqual(game.score(), [0, 41, 47.5]);
        }
        if (lesson.id === 38 && game.history.length === 14)
          assert.equal(game.captures[2], 1);
      }
    }
  });
}

test("每个专项都跳到有效的课程题目", () => {
  for (const group of topics)
    for (const [title, id, num] of group.entries) {
      assert.ok(course[id - 1].problems[num - 1]?.ask, title);
    }
});
