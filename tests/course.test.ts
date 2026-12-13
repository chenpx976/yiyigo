import { mistakeFrames } from "../src/lessons/mistakes";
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

test("wrong answers show legal, reversible examples without mutating the problem", () => {
  let reviewed = 0;
  for (const lesson of course)
    for (const [j, p] of lesson.problems.entries()) {
      const original = position(lesson.n, p);
      const saved = JSON.stringify(original);
      const keys =
        p.choices ??
        original.board.flatMap((v, i) =>
          !v || p.kind === "point" ? [coord(i, lesson.n)] : [],
        );
      for (const key of keys) {
        if (Object.hasOwn(p.answers, key)) continue;
        const game = restorePosition(original);
        const error =
          p.choices || p.kind === "point" ? null : playKey(game, key);
        const frames = mistakeFrames(
          original,
          game,
          p,
          key,
          lesson.id,
          j,
          error,
        );
        assert.ok(frames.length && frames.length <= 2);
        const last = frames.at(-1)!;
        if (last.game.history.length > game.history.length) {
          const replay = restorePosition(game);
          assert.equal(replay.play(last.game.history.at(-1)!.move), null);
          assert.deepEqual(last.game.board, replay.board);
          assert.equal(last.game.turn, original.turn);
        }
        for (const frame of frames) {
          assert.ok(frame.text);
          const seen = new Set<number>();
          for (const line of Object.values(frame.marks))
            for (const mark of tokens(line)) {
              const i = indexOfPoint(mark.split(":")[0], lesson.n);
              assert.ok(!seen.has(i), lesson.title + " " + key + " " + mark);
              seen.add(i);
            }
          assert.ok(seen.size > 0, lesson.title + " " + key);
        }
        reviewed++;
      }
      assert.equal(JSON.stringify(original), saved);
    }
  assert.ok(reviewed > 10000);
});
test("wrong moves illustrate escape, capture, direction, ko and record comparison", () => {
  function review(id: number, j: number, key: string) {
    const l = course[id - 1],
      p = l.problems[j],
      initial = position(l.n, p),
      game = restorePosition(initial);
    return mistakeFrames(initial, game, p, key, id, j, playKey(game, key));
  }
  const escape = review(1, 0, "A9");
  assert.equal(escape[1].game.board[indexOfPoint("E6", 9)], 2);
  assert.match(escape[1].text, /3 口气/);
  const capture = review(15, 0, "K10");
  assert.match(capture[1].text, /提走 2 子/);
  assert.equal(capture[1].game.board[indexOfPoint("E5", 13)], 0);
  assert.match(review(36, 0, "F7")[1].text, /G6.*3 口气/);
  const record = review(38, 1, "A1");
  assert.equal(record[1].game.history.length, 1);
  assert.match(record[1].text, /原谱/);
  const ko = review(35, 1, "C3");
  assert.equal(ko.length, 1);
  assert.match(ko[0].text, /回提/);
});
