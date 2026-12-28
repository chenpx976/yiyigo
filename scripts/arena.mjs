import { webkit } from "playwright";
import { createServer } from "vite";
import { writeFileSync } from "node:fs";
const ms = Number(process.env.ARENA_MS ?? 80);
if (!Number.isFinite(ms) || ms < 1) throw Error("Invalid ARENA_MS");
// Empty board and the opening four moves of mini-871010, mini-871031, mini-880528.
const openings = [[], [40, 42, 51, 47], [40, 20, 38, 22], [49, 31, 40, 32]];
// Only expose the fixed search limits inside the local benchmark server.
const probe = `
self.onmessage = async ({ data: { base, model, position, ms } }) => {
  try {
    const { session, backend } = await load(model, base, 60000);
    if (backend !== "WebGPU") throw Error(backend);
    const run = games => evaluate(session, games, 7.5);
    const { move, visits, searchMs } = await search(
      restorePosition(position), async g => (await run([g]))[0], model, 7.5,
      undefined, "standard", { size: 4, run }, true, { ms, visits: 128 }
    );
    self.postMessage({ move, visits, searchMs });
  } catch (e) {
    self.postMessage({ error: String(e) });
  }
};`;
const server = await createServer({
  base: "/yi/",
  cacheDir: "node_modules/.vite-arena",
  server: { host: "127.0.0.1", port: 0, hmr: false },
  plugins: [
    {
      name: "arena",
      enforce: "pre",
      transform(code, id) {
        if (id.split("?")[0].endsWith("/src/bot.worker.ts"))
          return code + "\n" + probe;
      },
    },
  ],
});
await server.listen();
let browser;
try {
  browser = await webkit.launch();
  const p = await browser.newPage();
  p.on("pageerror", console.error);
  const base = "http://127.0.0.1:" + server.httpServer.address().port + "/yi/";
  await p.goto(base + "ai/KataGo-LICENSE.txt");
  const report = {
    webkit: browser.version(),
    platform: process.platform,
    arch: process.arch,
    backend: "WebGPU",
    size: 9,
    komi: 7.5,
    ms,
    maxVisits: 128,
    batch: 4,
    openings,
    games: [],
  };
  for (const pair of [
    ["b10", "b15"],
    ["b15", "b20"],
    ["b10", "b20"],
  ]) {
    await p.evaluate(
      async ({ base, pair, ms }) => {
        const { Go } = await import(base + "src/engine.ts");
        const { areaTotals } = await import(base + "src/benson.ts");
        const players = {};
        for (const model of pair) {
          const w = new Worker(base + "src/bot.worker.ts", { type: "module" });
          players[model] = (position) =>
            new Promise((resolve, reject) => {
              const timeout = setTimeout(
                () => reject(Error("worker timeout")),
                90000,
              );
              w.onerror = (e) => reject(Error(e.message));
              w.onmessage = ({ data }) => {
                clearTimeout(timeout);
                data.error ? reject(Error(data.error)) : resolve(data);
              };
              w.postMessage({ model, base, position, ms });
            });
          await players[model](new Go(9));
        }
        window.match = async ({ black, white, opening }) => {
          const g = new Go(9),
            moves = [...opening],
            stats = {};
          for (const i of opening) if (g.play(i)) throw Error("opening");
          for (const m of pair) stats[m] = { turns: 0, visits: 0, searchMs: 0 };
          while (!g.ended && moves.length < 180) {
            const model = g.turn === 1 ? black : white;
            const { move, visits, searchMs } = await players[model](g);
            const err = g.play(move);
            if (err) throw Error(err);
            moves.push(move);
            const s = stats[model];
            s.turns++;
            s.visits += visits;
            s.searchMs += searchMs;
          }
          const [, b, w] = areaTotals(g, 7.5);
          return {
            black,
            white,
            winner: g.ended ? (b > w ? black : white) : null,
            margin: g.ended ? b - w : null,
            moves,
            stats,
          };
        };
      },
      { base, pair, ms },
    );
    for (const [index, opening] of openings.entries())
      for (const [black, white] of [pair, [...pair].reverse()]) {
        const game = await p.evaluate((args) => window.match(args), {
          black,
          white,
          opening,
        });
        report.games.push({ index, ...game });
        console.log(
          report.games.length,
          black,
          white,
          game.winner,
          game.margin,
          game.moves.length,
          game.stats,
        );
      }
    await p.reload();
  }
  writeFileSync("artifacts/arena.json", JSON.stringify(report, null, 2) + "\n");
} finally {
  await browser?.close();
  await server.close();
}
