import { Go } from "./engine";
import type { Cell, Color } from "./engine";
import { groups, restorePosition } from "./position";

export type Network = "b20" | "b6" | "b10" | "b15";
export type Level = "rave" | "local" | Network;
export type Depth = "quick" | "standard" | "deep";

// Time limits apply to tree exploration after evaluating the root position.
const budgets: Record<
  Network,
  Record<Depth, { visits: number; ms: number }>
> = {
  b20: {
    quick: { visits: 24, ms: 850 },
    standard: { visits: 128, ms: 3200 },
    deep: { visits: 512, ms: 8500 },
  },
  b6: {
    quick: { visits: 2, ms: 120 },
    standard: { visits: 4, ms: 240 },
    deep: { visits: 16, ms: 750 },
  },
  b10: {
    quick: { visits: 6, ms: 300 },
    standard: { visits: 24, ms: 850 },
    deep: { visits: 72, ms: 2300 },
  },
  b15: {
    quick: { visits: 8, ms: 500 },
    standard: { visits: 32, ms: 1600 },
    deep: { visits: 96, ms: 4200 },
  },
};

export interface Recommendation {
  moves: (number | null)[];
  ratings: { point: number; score: number }[];
}
export type Territory = { before?: Float32Array; after: Float32Array };
export interface Advice {
  territory?: Territory;
  backendNote?: string;
  backend?: "WebGPU" | "WASM";
  visits?: number;
  searchMs?: number;
  timing?: {
    thinkMs: number;
    loadMs: number;
    size: number;
    depth: Depth;
    reused: boolean;
  };
  batchSize?: number;
  suggestion?: Recommendation;
  response?: Recommendation;
  move: number | null;
  reply?: number | null;
  engine: Level;
  warning?: string;
  win?: number;
  loss?: number;
  lead?: number;
  difference?: number;
  bestLead?: number;
}

// Local ladder features only. Each defence can extend or capture an adjacent
// attacker. Unknown lines (ko, depth or node budget) never prove a capture.
function ladders(cells: Cell[], n: number) {
  const g = new Go(n);
  g.board = cells.slice();
  const trapped: number[] = [],
    attacks: { point: number; color: Color }[] = [];
  let budget = 128;
  function forced(
    anchor: number,
    defender: Color,
    defend: boolean,
    depth: number,
  ): boolean {
    if (!g.board[anchor]) return true;
    if (--budget < 0 || depth > 2 * n + 4) return false;
    const group = g.group(anchor);
    if (group.liberties.size > 2 || (defend && group.liberties.size !== 1))
      return false;
    const moves = group.liberties;
    const attacker = defender === 1 ? 2 : 1;
    if (defend)
      for (const i of group.stones)
        for (const q of g.neighbors(i)) {
          if (g.board[q] !== attacker) continue;
          const other = g.group(q);
          if (other.liberties.size === 1) moves.add([...other.liberties][0]);
        }
    for (const p of moves) {
      const err = g.play(p, defend ? defender : attacker);
      if (err?.includes("打劫")) return false;
      if (err) continue;
      const caught = forced(anchor, defender, !defend, depth + 1);
      g.undo();
      if (caught !== defend) return caught;
    }
    return defend;
  }
  for (const c of groups(g)) {
    if (budget <= 0) break;
    if (c.liberties.size > 2) continue;
    let caught = false;
    if (c.liberties.size === 1) caught = forced(c.anchor, c.color, true, 0);
    else
      for (const p of c.liberties) {
        if (g.play(p, c.color === 1 ? 2 : 1)) continue;
        if (forced(c.anchor, c.color, true, 1)) {
          attacks.push({ point: p, color: c.color });
          caught = true;
        }
        g.undo();
      }
    if (caught) trapped.push(...c.stones);
  }
  return { trapped, attacks };
}

// g170 input version 7, area rules. Mark single-colour regions without resolving dead stones.
export function features(g: Go, komi: number) {
  const area = g.board.length;
  const board = new Float32Array(22 * area);
  const rules = new Float32Array(19);
  const mark = (plane: number, i: number) => (board[plane * area + i] = 1);
  board.fill(1, 0, area);
  for (const chain of groups(g)) {
    for (const i of chain.stones) {
      mark(chain.color === g.turn ? 1 : 2, i);
      mark(chain.color === g.turn ? 18 : 19, i);
      if (chain.liberties.size <= 3) mark(2 + chain.liberties.size, i);
    }
    if (chain.color !== g.turn && chain.liberties.size === 1) {
      const i = [...chain.liberties][0];
      if (restorePosition(g).play(i)?.startsWith("打劫")) mark(6, i);
    }
  }
  const seen = new Set<number>();
  g.board.forEach((cell, i) => {
    if (cell || seen.has(i)) return;
    const region = new Set([i]);
    let colors = 0;
    for (const p of region) {
      seen.add(p);
      for (const q of g.neighbors(p)) {
        if (g.board[q]) colors |= g.board[q];
        else region.add(q);
      }
    }
    if (colors === 1 || colors === 2)
      for (const p of region) mark(colors === g.turn ? 18 : 19, p);
  });
  for (let k = 0; k < 5; k++) {
    const h = g.history.at(-1 - k);
    if (!h || h.color !== (k % 2 ? g.turn : 3 - g.turn)) break;
    if (h.move === null) rules[k] = 1;
    else mark(9 + k, h.move);
  }
  let previous = g.board;
  let chase = ladders(previous, g.n);
  for (const a of chase.attacks) if (a.color !== g.turn) mark(17, a.point);
  for (let k = 0; k < 3; k++) {
    const cells = k === 0 ? g.board : (g.history.at(-k)?.board ?? previous);
    if (cells !== previous) chase = ladders(cells, g.n);
    for (const p of chase.trapped) mark(14 + k, p);
    previous = cells;
  }
  const self = g.turn === 1 ? -komi : komi;
  rules[5] = self / 20;
  rules[6] = 1;
  rules[7] = 0.5;
  rules[14] = Number(g.passes > 0);
  const delta = (((self - (area % 2)) % 2) + 2) % 2;
  rules[18] = delta < 0.5 ? delta : delta < 1.5 ? 1 - delta : delta - 2;
  return { board, rules };
}

export interface Estimate {
  ownership?: Float32Array;
  policy: Float32Array;
  win: number;
  loss?: number;
  lead: number;
}
interface Edge {
  win?: number;
  loss?: number;
  ownership?: Float32Array;
  reserved?: boolean;
  point: number | null;
  prior: number;
  visits: number;
  total: number;
  children?: Edge[];
  lead?: number;
}

function expand(g: Go, logits: Float32Array): Edge[] {
  const order = Array.from(logits.keys())
    .filter((i) => !g.board[i])
    .sort((a, b) => logits[b] - logits[a]);
  const edges: Edge[] = [];
  let sum = 0;
  for (const i of order) {
    const point = i === g.board.length ? null : i;
    if (restorePosition(g).play(point)) continue;
    const prior = Math.exp(logits[i] - logits[order[0]]);
    edges.push({ point, prior, visits: 0, total: 0 });
    sum += prior;
    if (edges.length === 12) break;
  }
  for (const edge of edges) edge.prior /= sum;
  return edges;
}

function best(edges: Edge[]) {
  return edges.reduce((a, b) => (b.visits > a.visits ? b : a));
}

// Compare sibling moves only. Visits decide rank, the policy breaks ties.
// The extra policy mass is less than one visit, even in a very shallow tree.
function recommendation(edges: Edge[]): Recommendation {
  const support = (e: Edge) => e.visits + 0.5 * e.prior;
  const ranked = edges
    .filter((e) => e.point !== null && support(e) > 0)
    .sort((a, b) => support(b) - support(a))
    .slice(0, 3);
  const moves: (number | null)[] = [];
  let options: Edge[] | undefined = edges;
  while (options?.length && moves.length < 3) {
    const edge: Edge = best(options);
    moves.push(edge.point);
    options = edge.children;
  }
  return {
    moves,
    ratings: ranked
      .map((e) => ({
        point: e.point!,
        score: Math.round((100 * support(e)) / support(ranked[0])),
      }))
      .filter((r) => r.score > 0),
  };
}

// Bounded PUCT. Each edge stores results from the moving player's perspective.
export async function search(
  game: Go,
  evaluate: (g: Go) => Promise<Estimate>,
  engine: Network,
  komi: number,
  played?: number | null,
  depth: Depth = "standard",
  batch?: { size: number; run: (games: Go[]) => Promise<Estimate[]> },
  bot = false,
): Promise<Advice> {
  const root = await evaluate(game);
  const edges = expand(game, root.policy);
  const budget = budgets[engine][depth];
  const searchStart = performance.now();
  const deadline = searchStart + budget.ms;
  let visits = 0,
    batchSize = 0;
  while (visits < budget.visits) {
    const pending: { g: Go; path: Edge[]; terminal?: number }[] = [];
    const limit = Math.min(
      batch?.size ?? 1,
      budget.visits - visits,
      Math.max(1, Math.ceil(budget.visits / 3)),
    );
    for (let k = 0; k < limit; k++) {
      const g = restorePosition(game),
        path: Edge[] = [];
      let options = edges;
      for (;;) {
        const factor =
          1.45 * Math.sqrt(1 + options.reduce((s, e) => s + e.visits, 0));
        const score = (e: Edge) =>
          e.reserved
            ? -Infinity
            : (e.visits ? e.total / e.visits : 0.5) +
              (factor * e.prior) / (1 + e.visits);
        const edge = options.reduce((a, b) => (score(a) >= score(b) ? a : b));
        if (edge.reserved) {
          for (const parent of path) parent.visits--;
          break;
        }
        if (g.play(edge.point)) throw Error("非法搜索分支");
        path.push(edge);
        // Reserve a visit with zero reward while sibling leaves are gathered.
        edge.visits++;
        if (g.ended) {
          const totals = g.score(komi);
          pending.push({
            g,
            path,
            terminal:
              totals[1] === totals[2]
                ? 0.5
                : Number(totals[g.turn] > totals[3 - g.turn]),
          });
          break;
        }
        if (!edge.children) {
          edge.reserved = true;
          pending.push({ g, path });
          break;
        }
        options = edge.children;
      }
    }
    const leaves = pending
      .filter((p) => p.terminal === undefined)
      .map((p) => p.g);
    batchSize = Math.max(batchSize, leaves.length);
    const results =
      leaves.length === 0
        ? []
        : batch
          ? await batch.run(leaves)
          : [await evaluate(leaves[0])];
    let index = 0;
    for (const { g, path, terminal } of pending) {
      const edge = path.at(-1)!;
      let value = terminal;
      if (value === undefined) {
        const next = results[index++];
        edge.reserved = false;
        edge.lead = -next.lead;
        edge.win = next.win;
        edge.loss = next.loss;
        if (path.length === 1) edge.ownership = next.ownership;
        edge.children = expand(g, next.policy);
        value = next.win;
      }
      for (const e of path.reverse()) {
        value = 1 - value;
        e.total += value;
      }
    }
    visits += pending.length;
    if (performance.now() >= deadline) break;
  }
  const searchMs = performance.now() - searchStart;
  const choice = best(edges);
  let difference: number | undefined;
  if (
    played !== undefined &&
    played !== choice.point &&
    choice.lead !== undefined
  ) {
    const actual = restorePosition(game);
    if (!actual.play(played) && !actual.ended) {
      const actualLead =
        edges.find((e) => e.point === played)?.lead ??
        -(await evaluate(actual)).lead;
      difference = choice.lead - actualLead;
    }
  }
  let territory: Territory | undefined;
  if (root.ownership) {
    if (bot) {
      if (choice.ownership)
        territory = { before: root.ownership, after: choice.ownership };
    } else {
      const prior = restorePosition(game);
      prior.undo();
      const before =
        game.history.length && played === undefined
          ? (await evaluate(prior)).ownership
          : undefined;
      territory = { before, after: root.ownership };
    }
  }
  return {
    engine,
    visits,
    searchMs,
    batchSize,
    territory,
    difference,
    bestLead: choice.lead,
    move: choice.point,
    suggestion: recommendation(edges),
    response: choice.children && recommendation(choice.children),
    reply: choice.children && best(choice.children).point,
    // A bot reply is displayed after its move, from the next player's perspective.
    win: bot ? choice.win : root.win,
    loss: bot ? choice.loss : root.loss,
    lead: bot
      ? choice.lead === undefined
        ? undefined
        : -choice.lead
      : root.lead,
  };
}
