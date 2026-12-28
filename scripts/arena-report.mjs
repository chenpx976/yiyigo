import { readFileSync } from "node:fs";
import { strict as assert } from "node:assert";
import { Go } from "../src/engine.ts";
import { areaTotals } from "../src/benson.ts";

const { games, size, komi, openings, ms, maxVisits } = JSON.parse(
  readFileSync("artifacts/arena.json", "utf8"),
);
const models = ["b10", "b15", "b20"];
const rows = [];
for (const a of models)
  for (const b of models) {
    if (a >= b) continue;
    const pair = games.filter(
      (g) => [g.black, g.white].sort().join() === [a, b].join(),
    );
    for (const [i, opening] of openings.entries())
      for (const black of [a, b]) {
        const matches = pair.filter((g) => g.index === i && g.black === black);
        assert.equal(matches.length, 1);
        const game = matches[0];
        assert.deepEqual(game.moves.slice(0, opening.length), opening);
        const g = new Go(size);
        for (const m of game.moves) assert.equal(g.play(m), null);
        assert.equal(
          game.stats[a].turns + game.stats[b].turns,
          game.moves.length - opening.length,
        );
        const [, x, y] = areaTotals(g, komi);
        assert.equal(game.margin, g.ended ? x - y : null);
        assert.equal(
          game.winner,
          g.ended ? (x > y ? black : game.white) : null,
        );
      }
    const wins = (model) => pair.filter((g) => g.winner === model).length;
    rows.push({
      pair: a + " vs " + b,
      score: wins(a) + "–" + wins(b),
      unfinished: wins(null),
    });
  }
assert.equal(games.length, openings.length * 6);
console.log(size + "×" + size, ms + " ms", maxVisits + " visits");
console.table(rows);
console.table(
  models.map((model) => {
    let turns = 0,
      visits = 0,
      time = 0;
    for (const g of games) {
      const s = g.stats[model];
      if (!s) continue;
      turns += s.turns;
      visits += s.visits;
      time += s.searchMs;
    }
    return {
      model,
      wins: games.filter((g) => g.winner === model).length,
      turns,
      visitsPerMove: (visits / turns).toFixed(1),
      msPerMove: (time / turns).toFixed(1),
      visitsPerSecond: Math.round((1000 * visits) / time),
    };
  }),
);
