import type { Go } from "./engine";
import { chooseMove, restorePosition } from "./position";
import type { Advice, Depth } from "./kata";

type Stat = { visits: number; wins: number };
type Node = Stat & { children: Map<number, Node>; amaf: Map<number, Stat> };
function node(): Node {
  return { visits: 0, wins: 0, children: new Map(), amaf: new Map() };
}
function sample(g: Go, random: () => number) {
  const start = Math.floor(random() * g.board.length);
  for (let j = 0; j < g.board.length; j++) {
    const i = (start + j) % g.board.length;
    if (g.board[i] || g.neighbors(i).every((q) => g.board[q] === g.turn))
      continue;
    if (!g.play(i)) return i;
  }
  g.play(null);
  return null;
}

// RAVE shares later moves of the same color across siblings, once per simulation.
export function rave(
  game: Go,
  depth: Depth = "standard",
  komi = 7.5,
  random = Math.random,
): Advice {
  const [count, ms] = {
    quick: [64, 240],
    standard: [300, 700],
    deep: [1200, 1800],
  }[depth];
  const start = performance.now();
  const end = start + ms,
    root = node();
  const seed = chooseMove(game);
  if (seed === null) return { move: null, engine: "rave" };
  for (let trial = 0; trial < count; trial++) {
    const g = restorePosition(game);
    const path: Node[] = [root],
      moves: (number | null)[] = [];
    let cur = root;
    while (!g.ended && moves.length < 12) {
      const explore =
        cur.children.size < Math.min(32, 2 + Math.sqrt(cur.visits));
      let point: number | null = null;
      if (explore) {
        if (trial === 0 && !moves.length) {
          point = seed;
          g.play(seed);
        } else point = sample(g, random);
      } else {
        let high = -Infinity;
        for (const [i, child] of cur.children) {
          const a = cur.amaf.get(i);
          const beta = a
            ? a.visits /
              (a.visits + child.visits + (a.visits * child.visits) / 100)
            : 0;
          const score =
            ((1 - beta) * child.wins) / child.visits +
            beta * (a ? a.wins / a.visits : 0) +
            0.55 * Math.sqrt(Math.log(cur.visits + 1) / child.visits);
          if (score > high) {
            high = score;
            point = i;
          }
        }
        g.play(point);
      }
      moves.push(point);
      if (point === null) break;
      const existing = cur.children.get(point);
      const child: Node = existing ?? node();
      cur.children.set(point, child);
      path.push(child);
      cur = child;
      if (!existing) break;
    }
    while (!g.ended && moves.length < game.board.length * 1.3) {
      if (!(moves.length % 8) && performance.now() >= end) break;
      moves.push(sample(g, random));
    }
    const totals = g.score(komi);
    const reward =
      totals[1] === totals[2]
        ? 0.5
        : Number(totals[game.turn] > totals[3 - game.turn]);
    for (const [j, n] of path.entries()) {
      n.visits++;
      const nextWins = j % 2 === 0 ? reward : 1 - reward;
      n.wins += 1 - nextWins;
      const seen = new Set<number>();
      for (let k = j; k < moves.length; k += 2) {
        const i = moves[k];
        if (i === null || seen.has(i)) continue;
        seen.add(i);
        const stat = n.amaf.get(i) ?? { visits: 0, wins: 0 };
        stat.visits++;
        stat.wins += nextWins;
        n.amaf.set(i, stat);
      }
    }
    if (performance.now() >= end) break;
  }
  const searchMs = performance.now() - start;
  const ordered = (n: Node) =>
    [...n.children].sort(
      (a, b) => b[1].visits - a[1].visits || b[1].wins - a[1].wins,
    );
  const recommendation = (n: Node) => {
    const order = ordered(n);
    if (!order.length) return;
    const moves: number[] = [];
    for (let i = 0; i < 3; i++) {
      const step = ordered(n)[0];
      if (!step) break;
      moves.push(step[0]);
      n = step[1];
    }
    return {
      moves,
      ratings: order.slice(0, 3).map(([point, c]) => ({
        point,
        score: Math.round((c.visits * 100) / order[0][1].visits),
      })),
    };
  };
  const suggestion = recommendation(root)!;
  return {
    engine: "rave",
    visits: root.visits,
    searchMs,
    move: suggestion.moves[0],
    reply: suggestion.moves[1],
    suggestion,
    response: recommendation(root.children.get(suggestion.moves[0])!),
  };
}
