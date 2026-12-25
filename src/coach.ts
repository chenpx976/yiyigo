import { Go, analyzeMove } from "./engine";
import { groups, coord, restorePosition, geography } from "./position";

export const side = (color: number) => (color === 1 ? "黑" : "白");

export function beforeMove(game: Go, index: number) {
  const h = game.history[index];
  return restorePosition({
    ...h,
    n: game.n,
    turn: h.color,
    history: game.history.slice(0, index),
  });
}

export function danger(game: Go) {
  return groups(game)
    .filter((c) => c.liberties.size === 1)
    .sort(
      (a, b) =>
        Number(b.color === game.turn) - Number(a.color === game.turn) ||
        b.stones.size - a.stones.size,
    );
}

export function countLiberties(g: Go, i: number) {
  const group = g.group(i);
  const points = Array.from(group.liberties, (p) => coord(p, g.n));
  return (
    coord(i, g.n) +
    " 的" +
    side(g.board[i]) +
    "棋共 " +
    group.stones.size +
    " 子，共用 " +
    points.length +
    " 口气。" +
    (points.length <= 5 ? "气在 " + points.join("、") + "。" : "") +
    (points.length === 1
      ? "只剩一口气叫作被打吃。先看能否长出、连接或反提。"
      : "沿上下左右数空点，重复的只算一次，斜角不算。")
  );
}

export function explain(g: Go, i: number | null) {
  if (i === null)
    return "停一手。双方连续停手就结束，先确认有没有还能救或提的棋。";
  const a = analyzeMove(g, i);
  if (a.error)
    return (
      a.error +
      "。" +
      (a.error.includes("打劫")
        ? "先到别处交换，等局面改变后再考虑提回。"
        : "先看能否吃掉邻近的对手，腾出一口气。")
    );
  const reasons: string[] = [];
  if (a.captured.length)
    reasons.push("占住最后一口气，提掉 " + a.captured.length + " 子");
  if (a.rescued.length)
    reasons.push("救出原来只剩一口气的 " + a.rescued.length + " 子");
  if (a.connected > 1)
    reasons.push("把 " + a.connected + " 块棋连成一块，共享气");
  if (a.atari.length)
    reasons.push("让对方 " + a.atari.length + " 子只剩一口气，形成打吃");
  if (!reasons.length) {
    const zone = geography(i, g.n);
    reasons.push(
      zone.line === 1
        ? "贴着边走，少了一个出路"
        : zone.zone.includes("角")
          ? "角上可以借两条边围地"
          : zone.zone.includes("边")
            ? "沿边发展，可以借棋盘边界围地"
            : "向中腹发展，留意和附近同伴的联系",
    );
  }
  let note = reasons.join("，") + "。落下后这块棋有 " + a.liberties + " 口气。";
  if (a.liberties === 1) {
    const copy = restorePosition(g);
    copy.play(i);
    const p = [...copy.group(i).liberties][0];
    if (analyzeMove(copy, p).captured.includes(i))
      note +=
        "对方若下 " + coord(p, g.n) + "，就能提掉这 " + a.ownSize + " 子。";
  }
  return note;
}

export function commentary(g: Go, index: number) {
  const h = g.history[index];
  if (!h) return "先试着在角上落一子。角有两条边可以帮忙围地。";
  return (
    "第 " +
    (index + 1) +
    " 手 · " +
    side(h.color) +
    (h.move === null ? "" : coord(h.move, g.n)) +
    "　" +
    explain(beforeMove(g, index), h.move)
  );
}

export interface Moment {
  index: number;
  title: string;
  course: number;
  step: number;
}
export function highlights(g: Go, blackOnly = false): Moment[] {
  const moments: Moment[] = [];
  for (let i = g.history.length - 1; i >= 0; i--) {
    const h = g.history[i];
    if (h.move === null || (blackOnly && h.color !== 1)) continue;
    const after = g.history[i + 1] ?? g;
    const lost =
      (g.history[i + 2] ?? g).captures[3 - h.color] -
      after.captures[3 - h.color];
    const taken = after.captures[h.color] - h.captures[h.color];
    if (lost > 0)
      moments.push({
        index: i,
        title: "下一手被提 " + lost + " 子",
        course: 31,
        step: 0,
      });
    else if (taken > 0)
      moments.push({
        index: i,
        title: "提掉 " + taken + " 子",
        course: 1,
        step: 0,
      });
    else if (g.group(h.move, after.board).liberties.size === 1)
      moments.push({ index: i, title: "落子后仅剩一气", course: 2, step: 0 });
  }
  if (!moments.length) {
    const index = g.history.findIndex(
      (h) => h.move !== null && (!blackOnly || h.color === 1),
    );
    if (index >= 0)
      moments.push({ index, title: "第一手的方向", course: 13, step: 0 });
  }
  return moments
    .sort((a, b) => Number(b.course === 31) - Number(a.course === 31))
    .slice(0, 3);
}
