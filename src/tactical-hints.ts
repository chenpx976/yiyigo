import { Go, links } from './engine';
import type { Link } from './engine';
import { groups, restorePosition } from './position';
import type { Group } from './position';
import { linkRoutes } from './link-pattern';

export interface CutHint { point: number; links: Link[] }
export interface MoveHint { point: number; error: string | null; atari: Group[]; doubleAtari: boolean; captured: number[]; cuts: Link[] }
export function atariGroups(game: Go) { return groups(game).filter(g => g.liberties.size === 1); }
// Geometry names possible intrusion points only. Actual play must also be legal,
// leave both endpoints alive, and leave their real groups separate.
export function cutCandidates(game: Go): CutHint[] {
  if (game.ended) return [];
  const candidates = new Map<number, Link[]>();
  for (const link of links(game)) {
    if (link.kind === 'solid' || link.color === game.turn) continue;
    const open = linkRoutes(game.n, link).filter(route => route.every(p => game.board[p] !== game.turn));
    for (const p of new Set(open.flat())) {
      if (game.board[p]) continue;
      const list = candidates.get(p) ?? []; list.push(link); candidates.set(p, list);
    }
  }
  const result: CutHint[] = [];
  for (const [point, candidatesAtPoint] of candidates) {
    const copy = restorePosition(game);
    if (copy.play(point)) continue;
    const viable = candidatesAtPoint.filter(l => copy.board[l.i] === l.color && copy.board[l.j] === l.color && !copy.group(l.i).stones.has(l.j));
    if (viable.length) result.push({ point, links: viable });
  }
  return result.sort((a,b) => a.point-b.point);
}
export function previewMove(game: Go, point: number, cuts = cutCandidates(game)): MoveHint {
  const copy = restorePosition(game), error = copy.play(point);
  if (error) return {point,error,atari:[],doubleAtari:false,captured:[],cuts:[]};
  // Only newly threatened groups count; unrelated existing atari is not a double attack.
  const atari = groups(copy).filter(g => g.color !== game.turn && g.liberties.size === 1 &&
    [...g.stones].some(p => game.neighbors(point).includes(p)) && game.group(g.anchor).liberties.size > 1);
  return {point,error:null,atari,doubleAtari:atari.length >= 2,
    captured:game.board.flatMap((c,p) => c && !copy.board[p] ? [p] : []),
    cuts:cuts.find(c => c.point === point)?.links ?? []};
}
