// Area-scoring, no suicide. See KataGo Board::calculateAreaForPla
// (MIT, public/ai/KataGo-code-LICENSE.txt).
import type { Go, Color } from "./engine";
import { groups } from "./position";

const tables = new Map<number, number[][]>();
export function adjacent(g: Go) {
  let table = tables.get(g.n);
  if (!table) {
    table = g.board.map((_, i) => g.neighbors(i));
    tables.set(g.n, table);
  }
  return table;
}

type Region = {
  points: number[];
  boundary: Set<number>;
  vital: number[];
  interior: number;
  invaded: boolean;
  safe: boolean;
};

// Connected components of *everything except* this colour. A throw-in can
// join two apparent eyes. Only empty intersections have to be liberties.
export function benson(g: Go, chains = groups(g)) {
  const cells = g.board,
    neighbors = adjacent(g);
  const area = new Uint8Array(cells.length);
  const vitalEyes = new Map<number, number[][]>();
  const head = new Int16Array(cells.length).fill(-1);
  for (const c of chains) for (const p of c.stones) head[p] = c.anchor;
  for (const color of [1, 2] as Color[]) {
    const own = chains.filter((c) => c.color === color);
    if (!own.length) continue;
    const seen = new Uint8Array(cells.length);
    const regions: Region[] = [];
    const support = new Uint16Array(cells.length);
    for (let start = 0; start < cells.length; start++) {
      if (cells[start] || seen[start]) continue;
      const points = [start],
        boundary = new Set<number>();
      seen[start] = 1;
      const vital = [
        ...new Set(
          neighbors[start]
            .filter((q) => cells[q] === color)
            .map((q) => head[q]),
        ),
      ];
      let interior = 0,
        invaded = false;
      for (let j = 0; j < points.length; j++) {
        const p = points[j],
          around = neighbors[p];
        let borders = false;
        for (const q of around) {
          if (cells[q] === color) {
            boundary.add(head[q]);
            borders = true;
          } else if (!seen[q]) {
            seen[q] = 1;
            points.push(q);
          }
        }
        if (!borders) interior++;
        if (cells[p]) invaded = true;
        else
          for (let k = vital.length - 1; k >= 0; k--)
            if (!around.some((q) => head[q] === vital[k])) vital.splice(k, 1);
      }
      for (const id of vital) support[id]++;
      regions.push({ points, boundary, vital, interior, invaded, safe: true });
    }
    // Eliminate unsupported boundaries to a fixed point. An invalidated
    // region must only be subtracted once, even if several blocks fail.
    const pending = own
      .filter((c) => support[c.anchor] < 2)
      .map((c) => c.anchor);
    for (const id of pending) {
      for (const r of regions) {
        if (!r.safe || !r.boundary.has(id)) continue;
        r.safe = false;
        for (const v of r.vital) if (--support[v] === 1) pending.push(v);
      }
    }
    for (const c of own)
      if (support[c.anchor] >= 2) {
        for (const p of c.stones) area[p] = color;
        vitalEyes.set(c.anchor, []);
      }
    for (const r of regions) {
      if (r.safe) {
        for (const id of r.vital)
          vitalEyes.get(id)!.push(r.points.filter((p) => !cells[p]));
      }
      const secure = r.safe && (!r.invaded || r.interior <= 1);
      if (secure || !r.invaded)
        for (const p of r.points) if (secure || !area[p]) area[p] = color;
    }
  }
  // Ordinary stones and uncontested empty regions are network inputs,
  // never a proof that the enclosing stones are alive.
  for (let p = 0; p < cells.length; p++) if (!area[p]) area[p] = cells[p];
  return { area, vitalEyes };
}

// Count only the area map, never alter the stones, prisoners or move record.
export function areaTotals(g: Go, komi: number) {
  const totals = [0, 0, komi];
  for (const owner of benson(g).area) if (owner) totals[owner]++;
  return totals;
}
