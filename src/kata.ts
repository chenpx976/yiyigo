import { adaptiveBudget, type Budget } from "./search-budget";
import type { Go } from "./engine";
import { areaTotals, benson } from "./benson";
import { koAt, ladders } from "./ladder";
import { groups, restorePosition } from "./position";

export type Network = "b20" | "b6" | "b10" | "b15";
export type Level = "rave" | "local" | Network;
export type Depth = "quick" | "standard" | "deep";

// Time limits apply to tree exploration after evaluating the root position.
const budgets: Record<Network, Record<Depth, Budget>> = {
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
  temporary?: boolean;
  territory?: Territory;
  backendNote?: string;
  backend?: "WebGPU" | "WASM";
  budget?: Budget;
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

// KataGo V7 for this game's positional superko, area scoring, no tax,
// no suicide and no button. Encore and optional handicap planes stay zero.
export function features(
  g: Go,
  komi: number,
  board = new Float32Array(22 * g.board.length),
  rules = new Float32Array(19),
) {
  const area = g.board.length;
  const mark = (plane: number, i: number) => (board[plane * area + i] = 1);
  board.fill(1, 0, area);
  const chains = groups(g);
  const { area: owners } = benson(g, chains);
  for (const chain of chains) {
    for (const i of chain.stones) {
      mark(chain.color === g.turn ? 1 : 2, i);
      if (chain.liberties.size >= 1 && chain.liberties.size <= 3)
        mark(2 + chain.liberties.size, i);
    }
    if (chain.color !== g.turn && chain.liberties.size === 1) {
      const [i] = chain.liberties;
      if (restorePosition(g).play(i)?.startsWith("打劫")) mark(6, i);
    }
  }
  for (let i = 0; i < area; i++)
    if (owners[i]) mark(owners[i] === g.turn ? 18 : 19, i);
  let history = 0;
  for (let k = 0; k < (g.ended ? 1 : 5); k++) {
    const h = g.history.at(-1 - k);
    if (!h || h.color !== (k % 2 ? g.turn : 3 - g.turn)) break;
    history++;
    if (h.move === null) rules[k] = 1;
    else mark(9 + k, h.move);
  }
  let chase = ladders(g.board, g.n, koAt(g, 0));
  for (const a of chase.attacks) if (a.color !== g.turn) mark(17, a.point);
  for (let k = 0; k < 3; k++) {
    if (k && k <= history)
      chase = ladders(g.history.at(-k)!.board, g.n, koAt(g, k));
    for (const i of chase.trapped) mark(14 + k, i);
  }
  const self = Math.min(
    area + 20,
    Math.max(-area - 20, g.turn === 1 ? -komi : komi),
  );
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
  policy?: Budget | "adaptive",
): Promise<Advice> {
  const root = await evaluate(game);
  const edges = expand(game, root.policy);
  const base = budgets[engine][depth];
  const adaptive =
    policy === "adaptive"
      ? adaptiveBudget(base, engine, depth, bot)
      : undefined;
  const budget =
    typeof policy === "object" ? policy : (adaptive?.budget ?? base);
  const searchStart = performance.now();
  const deadline = searchStart + budget.ms;
  let visits = 0,
    batchSize = 0;
  while (visits < budget.visits) {
    const started = adaptive ? performance.now() : 0;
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
          const totals = areaTotals(g, komi);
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
    const now = performance.now();
    adaptive?.update(visits, leaves.length, now - started);
    if (now >= deadline) break;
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
    budget: adaptive?.budget,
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
