// node --import tsx scripts/katago-reference.mjs KATAGO GTP_CONFIG B6 B10 B15 B20
import { execFileSync } from "node:child_process";
import {
  readdirSync,
  readFileSync,
  writeFileSync,
  mkdtempSync,
  rmSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";
import { Go, parseSGF } from "../src/engine.ts";
import { features } from "../src/kata.ts";
import { coord } from "../src/position.ts";

const [exe, config, ...models] = process.argv.slice(2).map((p) => resolve(p));
const cases = [];
function add(id, n, black = [], white = [], moves = [], komi = 7.5) {
  const g = new Go(n);
  for (const p of black) g.board[p] = 1;
  for (const p of white) g.board[p] = 2;
  for (const p of moves) assert.equal(g.play(p), null, id);
  cases.push({ id, n, black, white, moves, komi });
}
add("empty", 9);
add("first", 9, [], [], [40]);
add("pass", 9, [], [], [40, 31, 39, null], 6.5);
add("ko", 9, [1, 9, 19], [10, 2, 20, 12], [11]);
add("atari", 9, [0], [1, 10, 18]);
add("ladder", 19, [21, 39, 58], [40]);
add("breaker", 19, [21, 39, 58], [40, 140]);
add("invader", 9, [1, 2, 3, 5, 9, 10, 11, 12, 13, 14], [80]);
// Black has a separate eye at 0 and a two-point eye with a trapped stone at 3.
add("benson", 9, [1, 2, 5, 9, 10, 11, 12, 13, 14], [3, 80]);
add("single", 9, [2, 5, 10, 11, 12, 13, 14], [3, 80]);
for (const [name, steps] of [
  ["mini-871010", [15, 32, 40]],
  ["pro13-4", [20, 55, 80]],
  ["alpha-lee-1", [28, 100, 145]],
  ["alpha-lee-4", [77, 78, 126]],
]) {
  const k = parseSGF(readFileSync("public/games/" + name + ".sgf", "utf8"));
  for (const t of steps) {
    assert.ok(t <= k.moves.length);
    add(
      name + "-" + t,
      k.n,
      [],
      [],
      k.moves.slice(0, t).map(({ i, color }, j) => {
        assert.equal(color, 1 + (j % 2));
        return i;
      }),
      Number(k.root.KM[0]),
    );
  }
}
const rules = {
  ko: "POSITIONAL",
  scoring: "AREA",
  suicide: false,
  tax: "NONE",
  whiteHandicapBonus: "0",
  friendlyPassOk: false,
};
const commands = cases.flatMap(({ n, black, white, moves, komi }) => {
  const stones = [
    ...black.map((p) => "b " + coord(p, n)),
    ...white.map((p) => "w " + coord(p, n)),
  ];
  return [
    "boardsize " + n,
    "clear_board",
    "kata-set-rules " + JSON.stringify(rules),
    "komi " + komi,
    ...(stones.length ? ["set_position " + stones.join(" ")] : []),
    ...moves.map(
      (p, j) =>
        "play " + (j % 2 ? "w " : "b ") + (p === null ? "pass" : coord(p, n)),
    ),
    "kata-raw-nn 0",
  ];
});
const sweep = process.env.KATAGO_SWEEP === "1";
const timings = [];
if (sweep) {
  cases.length = commands.length = 0;
  for (const name of readdirSync("public/games").filter((f) =>
    f.endsWith(".sgf"),
  )) {
    const k = parseSGF(readFileSync("public/games/" + name, "utf8"));
    assert.equal(k.setup.length, 0);
    const g = new Go(k.n),
      komi = Number(k.root.KM?.[0] ?? 7.5);
    commands.push(
      "boardsize " + k.n,
      "clear_board",
      "kata-set-rules " + JSON.stringify(rules),
      "komi " + komi,
    );
    for (const { i, color } of k.moves) {
      assert.equal(g.play(i, color), null);
      commands.push(
        "play " +
          (color === 1 ? "b " : "w ") +
          (i === null ? "pass" : coord(i, k.n)),
      );
      if (g.ended) continue;
      commands.push("kata-raw-nn 0");
      const start = performance.now();
      const encoded = features(g, komi);
      timings.push(performance.now() - start);
      cases.push({ id: name + "-" + g.history.length, n: g.n, encoded });
    }
  }
  timings.sort((a, b) => a - b);
  console.log(
    "Feature ms p50/p95",
    timings[Math.floor(timings.length / 2)],
    timings[Math.floor(timings.length * 0.95)],
  );
}
const outputs = {};
const cwd = mkdtempSync(join(tmpdir(), "kata-ref-"));
try {
  assert.equal(models.length, sweep ? 1 : 4);
  for (const [i, path] of models.entries()) {
    const name = ["b6", "b10", "b15", "b20"][i];
    const hash = createHash("sha256").update(readFileSync(path)).digest("hex");
    assert.ok(
      readFileSync("scripts/export-kata.py", "utf8").includes(
        '"' + hash + '": "' + name + '"',
      ),
    );
    const raw = execFileSync(
      exe,
      [
        "gtp",
        "-model",
        path,
        "-config",
        config,
        "-override-config",
        "numSearchThreads=1,nnCacheSizePowerOfTwo=10,nnMutexPoolSizePowerOfTwo=8",
      ],
      {
        cwd,
        input: commands.join("\n") + "\nquit\n",
        encoding: "utf8",
        maxBuffer: sweep ? 128000000 : 16000000,
        stdio: ["pipe", "pipe", "pipe"],
      },
    );
    assert.doesNotMatch(raw, /^\?/m);
    const rows = raw.split(/\n\n/).filter((row) => row.includes("symmetry 0"));
    assert.equal(rows.length, cases.length);
    outputs[name] = rows.map((row, j) => {
      const lines = row.replace(/^= /, "").trim().split("\n");
      const numbers = (s) => s.trim().split(/\s+/).map(Number);
      const field = (k) =>
        lines.find((s) => s.startsWith(k + " "))?.slice(k.length + 1);
      const grid = (k) =>
        numbers(
          lines
            .slice(lines.indexOf(k) + 1, lines.indexOf(k) + 1 + cases[j].n)
            .join(" "),
        );
      if (sweep)
        assert.ok(
          field("v7spatial"),
          "Apply katago-inputs.patch before running the sweep",
        );
      if (field("v7spatial")) {
        const input = {
          ones: numbers(field("v7spatial")),
          rules: numbers(field("v7global")),
        };
        if (sweep) {
          const { encoded, id } = cases[j];
          assert.deepEqual(Float32Array.from(input.rules), encoded.rules, id);
          const expected = new Float32Array(encoded.board.length);
          for (const p of input.ones) expected[p] = 1;
          assert.deepEqual(expected, encoded.board, id);
          return;
        }
        if (i) assert.deepEqual(input, cases[j].input);
        else cases[j].input = input;
      }
      const policy = grid("policy"),
        ownership = grid("whiteOwnership");
      assert.equal(policy.length, cases[j].n ** 2);
      assert.equal(ownership.length, policy.length);
      policy.push(+field("policyPass"));
      return {
        policy,
        ownership,
        win: +field("whiteWin"),
        loss: +field("whiteLoss"),
        lead: +field("whiteLead"),
      };
    });
    console.log(name, rows.length);
  }
  const file = "tests/reference/katago-v7.json";
  if (sweep) console.log("All record inputs matched");
  else if (cases[0].input)
    writeFileSync(file, JSON.stringify({ cases, outputs }) + "\n");
  else
    assert.deepEqual(
      JSON.parse(JSON.stringify(outputs)),
      JSON.parse(readFileSync(file, "utf8")).outputs,
    );
} finally {
  rmSync(cwd, { recursive: true, force: true });
}
