import { Go, type Cell, type Color } from "./engine";
import { groups, restorePosition } from "./position";
import { adjacent } from "./benson";

// Simple ko for the ladder reader. Plane 6 separately includes positional superko.
export function koAt(g: Go, k: number) {
  const last = g.history.at(-1 - k);
  if (last?.move == null) return -1;
  const cells = k ? g.history.at(-k)!.board : g.board;
  const neighbors = g.neighbors(last.move);
  if (neighbors.some((q) => cells[q] === last.color)) return -1;
  const empty = neighbors.filter((q) => !cells[q]);
  if (empty.length !== 1 || !last.board[empty[0]]) return -1;
  const caps = k ? g.history.at(-k)!.captures : g.captures;
  return caps[last.color] - last.captures[last.color] === 1 ? empty[0] : -1;
}

type Reading = {
  trapped: number[];
  attacks: { point: number; color: Color }[];
};
const recent = new Map<string, Reading>();

// The previous two boards recur across all siblings of a PUCT node.
// Cache by contents, not array identity (Go.play mutates its board).
export function ladders(
  cells: Cell[],
  n: number,
  ko = -1,
  target = -1,
): Reading {
  const key = target + "/" + ko + "/" + cells.join("");
  const old = recent.get(key);
  if (old) return old;
  const g = new Go(n);
  g.board = cells.slice();
  const neighbors = adjacent(g);
  g.neighbors = (i) => neighbors[i];
  const result: Reading = { trapped: [], attacks: [] };
  // Independent budget per starting move. Never count an unfinished
  // defence as a win for the attacker.
  let nodes = 0,
    unknown = false;
  const open = (p: number) =>
    neighbors[p].reduce((s, q) => s + Number(!g.board[q]), 0);
  function forced(
    anchor: number,
    defender: Color,
    defend: boolean,
    depth: number,
  ): boolean {
    if (++nodes > (target < 0 ? 25000 : 512) || depth >= cells.length * 1.5) {
      unknown = true;
      return false;
    }
    const group = g.group(anchor);
    const libs = group.liberties;
    if (!defend && libs.size < 2) return true;
    if (libs.size > (defend ? 1 : 2)) return false;
    const attacker = defender === 1 ? 2 : 1;
    const moves = new Set<number>();
    // In a double-ko capture race, connecting either mouth can still
    // leave only two liberties. A nearby countercapture defeats this shortcut.
    if (!defend && [...libs].every((p) => open(p) === 0)) {
      const mouths = [...libs].every((p) => {
        if (neighbors[p].some((q) => g.board[q] !== defender)) return false;
        const vulnerable = neighbors[p].filter(
          (q) => g.group(q).liberties.size === 1,
        );
        if (vulnerable.length !== 1 || g.group(vulnerable[0]).stones.size !== 1)
          return false;
        if (g.play(p, defender)) return true;
        const blocked = g.group(p).liberties.size <= 2;
        g.undo();
        return blocked;
      });
      if (
        mouths &&
        ![...group.stones].some((p) =>
          neighbors[p].some(
            (q) => g.board[q] === attacker && g.group(q).liberties.size === 1,
          ),
        )
      )
        return true;
    }
    if (defend) {
      const [escape] = libs;
      if (open(escape) >= 3) return false;
      const checked = new Set<number>();
      for (const p of group.stones)
        for (const q of neighbors[p]) {
          if (g.board[q] !== attacker || checked.has(q)) continue;
          const other = g.group(q);
          for (const stone of other.stones) checked.add(stone);
          if (other.liberties.size === 1) moves.add([...other.liberties][0]);
        }
      moves.add(escape);
    } else {
      const [a, b] = libs;
      const linked = neighbors[a].includes(b);
      if (linked || open(b) < 3) moves.add(a);
      if (linked || open(a) < 3) moves.add(b);
    }
    for (const p of moves) {
      const before = g.captures[attacker];
      const err = g.play(p, defend ? defender : attacker);
      if (err) {
        if (defend && err.startsWith("打劫")) return false;
        continue;
      }
      const createsKo =
        !defend &&
        g.captures[attacker] === before + 1 &&
        open(p) === 1 &&
        !neighbors[p].some((q) => g.board[q] === attacker);
      const caught = !createsKo && forced(anchor, defender, !defend, depth + 1);
      g.undo();
      if (unknown) return false;
      if (caught !== defend) return caught;
    }
    return defend;
  }
  for (const c of target < 0
    ? groups(g)
    : [{ ...g.group(target), anchor: target, color: cells[target] as Color }]) {
    if (!c.liberties.size || c.liberties.size > 2) continue;
    let caught = false;
    nodes = 0;
    unknown = false;
    if (c.liberties.size === 1) caught = forced(c.anchor, c.color, true, 0);
    else
      for (const p of c.liberties) {
        if (p === ko || g.play(p, c.color === 1 ? 2 : 1)) continue;
        nodes = 0;
        unknown = false;
        if (forced(c.anchor, c.color, true, 0)) {
          result.attacks.push({ point: p, color: c.color });
          caught = true;
        }
        g.undo();
      }
    if (caught) result.trapped.push(...c.stones);
  }
  if (recent.size >= 64) recent.delete(recent.keys().next().value!);
  recent.set(key, result);
  return result;
}

// UI reads only the selected group. Require a legal first atari in the
// real history and never suggest attacking our own stones.
export function ladderAttack(g: Go, target: number) {
  if (
    g.ended ||
    !g.board[target] ||
    g.board[target] === g.turn ||
    g.group(target).liberties.size !== 2
  )
    return;
  for (const { point } of ladders(g.board, g.n, koAt(g, 0), target).attacks) {
    const next = restorePosition(g);
    if (
      !next.play(point) &&
      koAt(next, 0) < 0 &&
      next.group(target).liberties.size === 1
    )
      return point;
  }
}
