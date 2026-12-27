import { ladderAttack } from "./ladder";
import { moveTerm } from "./move-guidance";
import { linkRoutes } from "./link-pattern";
import { Go, analyzeMove, type MoveAnalysis } from "./engine";
import {
  groups,
  coord,
  restorePosition,
  geography,
  type Group,
} from "./position";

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
  const chase = points.length === 2 ? ladderAttack(g, i) : undefined;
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
    (chase !== undefined
      ? `有征子机会。先下 ${coord(chase, g.n)} 打吃，沿途每次只给对方留一口气。若逃路上有接应的棋，征子就可能失败。`
      : points.length === 1
        ? "只剩一口气叫作被打吃。先看能否长出、连接或反提。"
        : "沿上下左右数空点，重复的只算一次，斜角不算。")
  );
}

// References are always relative to the position just before the move. In
// particular a replay must not use captures or continuations from later turns.
function distance(g: Go, a: number, b: number) {
  return (
    Math.abs((a % g.n) - (b % g.n)) +
    Math.abs(Math.floor(a / g.n) - Math.floor(b / g.n))
  );
}
function region(g: Go, i: number) {
  const x = i % g.n,
    y = Math.floor(i / g.n),
    mid = (g.n - 1) / 2;
  const vertical = y < mid ? "上" : y > mid ? "下" : "";
  const horizontal = x < mid ? "左" : x > mid ? "右" : "";
  const { zone } = geography(i, g.n);
  if (zone === "中央" || (!vertical && !horizontal)) return "中腹";
  if (zone === "角部" && vertical && horizontal)
    return `${horizontal}${vertical}角`;
  return (Math.abs(x - mid) > Math.abs(y - mid) ? horizontal : vertical) + "边";
}

function recent(g: Go, color: number) {
  return g.history
    .slice(-6)
    .reverse()
    .flatMap((h) =>
      h.color === color && h.move !== null && g.board[h.move] === color
        ? [h.move]
        : [],
    );
}

// Describe what changed in the local fight. An intention is an interpretation,
// whereas a change in liberties or a legal capture is directly verifiable.
function purpose(g: Go, i: number, a: MoveAnalysis, after: Go): string {
  const at = (p: number) => coord(p, g.n);
  const own = recent(g, g.turn),
    other = recent(g, 3 - g.turn);
  const nearby = g.neighbors(i);
  const allies = nearby.filter((p) => g.board[p] === g.turn);
  const enemies = nearby.filter((p) => g.board[p] === 3 - g.turn);
  const previous = g.history.at(-1)?.move;
  if (a.captured.length) {
    const target = other.find((p) => a.captured.includes(p)) ?? a.captured[0];
    const result = `填上 ${at(target)} 最后一口气，提掉 ${a.captured.length} 子。`;
    if (a.rescued.length)
      return `${result}同时救出己方 ${a.rescued.length} 子。`;
    if (a.atari.length) return `${result}${at(a.atari[0])} 也只剩一气。`;
    return result;
  }
  if (a.rescued.length) {
    const saved = at(a.rescued[0]);
    const attack = a.liberties === 2 ? ladderAttack(after, i) : undefined;
    if (attack !== undefined)
      return `${saved} 从一气长到两气，仍有被征吃的风险。对方可在 ${at(attack)} 打吃，接着一路追赶。先找能接应的同伴。`;
    const effect = a.connected > 1 ? "接上同伴" : "往外长一步";
    return `${saved} 原来只剩一气，${effect}救出 ${a.rescued.length} 子，现有 ${a.liberties} 口气。`;
  }
  if (a.atari.length) {
    const target = other.find((p) => a.atari.includes(p)) ?? a.atari[0];
    const chain = after.group(target);
    const liberty = [...chain.liberties][0];
    const pressure = own
      .filter((p) => g.neighbors(p).some((x) => chain.stones.has(x)))
      .slice(0, 2)
      .reverse();
    const lead = pressure.length
      ? `配合 ${pressure.map(at).join("、")} 打吃，`
      : "打吃！";
    const double = chain.stones.size < a.atari.length;
    return `${double ? "同时打吃多块棋。" : lead}${at(target)} 从 ${g.group(target).liberties.size} 气变成一气，只剩 ${at(liberty)}。`;
  }
  if (a.connected > 1) {
    const second = allies.find((p) => !g.group(allies[0]).stones.has(p))!;
    return `把 ${at(allies[0])} 和 ${at(second)} 接成一块，共用 ${a.liberties} 口气。`;
  }
  if (enemies.length) {
    const targets = enemies
      .map((p) => ({ p, chain: after.group(p) }))
      .sort((x, y) => x.chain.liberties.size - y.chain.liberties.size);
    const { p, chain } = targets[0];
    const separated = enemies.find((q) => !chain.stones.has(q));
    if (separated !== undefined)
      return `占住 ${at(p)} 和 ${at(separated)} 都能接到的点，让两块棋没法从这里连起来。`;
    // If the opponent just reached out with a knight's move, name the
    // route this stone blocks. Other routes can still be open.
    if (previous != null && other.includes(previous)) {
      const partner = other.find(
        (q) =>
          distance(g, previous, q) === 3 &&
          Math.abs((previous % g.n) - (q % g.n)) > 0 &&
          Math.abs((previous % g.n) - (q % g.n)) < 3 &&
          !g.group(previous).stones.has(q),
      );
      if (
        partner !== undefined &&
        linkRoutes(g.n, { i: previous, j: partner, kind: "knight" }).some(
          (r) => r.includes(i) && r.every((x) => !g.board[x]),
        )
      ) {
        return `${allies.length ? "接上 " + at(allies[0]) + "，" : ""}挡住 ${at(previous)} 和 ${at(partner)} 之间的一条路。对方还可能绕开。`;
      }
    }
    if (
      allies.length &&
      previous != null &&
      chain.stones.has(previous) &&
      a.liberties > g.group(allies[0]).liberties.size
    )
      return `给 ${at(allies[0])} 增加出路，同时把 ${at(p)} 压到 ${chain.liberties.size} 气。`;
    const contact = allies.length
      ? `从 ${at(allies[0])} 长出，贴住 ${at(p)}`
      : previous === p
        ? "紧贴刚下的 " + at(p)
        : "贴住 " + at(p);
    const before = g.group(p).liberties.size,
      now = chain.liberties.size;
    return `${contact}，让它从 ${before} 气减到 ${now} 气。${now === 2 ? "再被紧一气就会遭到打吃。" : ""}`;
  }
  if (allies.length) {
    const p = allies[0],
      priorChain = g.group(p),
      old = priorChain.liberties.size;
    const pressure = other.find((q) =>
      g.neighbors(q).some((x) => priorChain.stones.has(x)),
    );
    if (pressure !== undefined && a.liberties > old)
      return `缓解 ${at(pressure)} 的挤压，从 ${at(p)} 长出，整块棋从 ${old} 气增到 ${a.liberties} 气。`;
    const near = other.find(
      (q) => distance(g, q, i) === 2 && distance(g, q, p) > 2,
    );
    if (near !== undefined)
      return `从 ${at(p)} 向 ${at(near)} 靠近，可能想在对方接近前先站稳。`;
    const change =
      a.liberties > old
        ? `多了 ${a.liberties - old} 口气`
        : a.liberties < old
          ? `反而少了 ${old - a.liberties} 口气`
          : "气数没变";
    return `从 ${at(p)} 伸向${region(g, i)}，整块棋${change}。`;
  }
  const nearest = (points: number[]) =>
    points.sort((x, y) => distance(g, i, x) - distance(g, i, y))[0];
  const friend = nearest(own),
    rival = nearest(other);
  const gap = (p: number) =>
    nearby.find((q) => !g.board[q] && g.neighbors(q).includes(p));
  const closeRivals = other.filter((q) => distance(g, i, q) === 2);
  if (
    closeRivals.length >= 2 &&
    !g.group(closeRivals[0]).stones.has(closeRivals[1])
  )
    return `落在 ${closeRivals.slice(0, 2).map(at).join(" 和 ")} 附近，可能想挡住这两块棋靠拢的路。`;
  if (rival !== undefined && distance(g, i, rival) === 2) {
    const between = gap(rival)!;
    if (
      friend !== undefined &&
      distance(g, i, friend) === 2 &&
      gap(friend) !== undefined
    )
      return `靠近 ${at(rival)} 的同时，也给己方 ${at(friend)} 留了从 ${at(gap(friend)!)} 接上的机会。`;
    const diagonal =
      i % g.n !== rival % g.n &&
      Math.floor(i / g.n) !== Math.floor(rival / g.n);
    const direction =
      i % g.n > rival % g.n
        ? "右"
        : i % g.n < rival % g.n
          ? "左"
          : i > rival
            ? "下"
            : "上";
    return diagonal
      ? `斜靠近 ${at(rival)}，可以从 ${at(between)} 一侧施压。`
      : `与 ${at(rival)} 隔着 ${at(between)}，可能想限制它往${direction}发展。`;
  }
  if (friend !== undefined && distance(g, i, friend) <= 3) {
    const bridge = gap(friend);
    if (bridge !== undefined)
      return `和 ${at(friend)} 隔着 ${at(bridge)} 呼应。还没连上，留意这个空点。`;
    const aligned =
      i % g.n === friend % g.n ||
      Math.floor(i / g.n) === Math.floor(friend / g.n);
    return `从 ${at(friend)}${aligned ? " 隔两格往" : " 斜着跳向"}${region(g, i)}，可能想扩大活动范围，途中仍有空隙。`;
  }
  const place = region(g, i);
  if (!g.board.some(Boolean))
    return place === "中腹"
      ? "先占中腹，往四个方向都能发展。"
      : `先在${place}落脚，给后续围地留个起点。`;
  if (
    previous != null &&
    distance(g, i, previous) > 3 &&
    place !== region(g, previous)
  ) {
    const prior = own[0];
    if (
      prior !== undefined &&
      distance(g, prior, previous) <= 2 &&
      g.group(prior).liberties.size >= 3
    )
      return `${at(prior)} 还有 ${g.group(prior).liberties.size} 气，可以先转到${place}发展。`;
    return `没有紧跟 ${at(previous)}，转到${place}找新的落脚点。`;
  }
  if (rival !== undefined && distance(g, i, rival) <= 3)
    return `朝 ${at(rival)} 一侧靠近，可能想限制对方在${place}的发展。`;
  return (
    `在${place}第 ${geography(i, g.n).line} 路落子，` +
    (friend === undefined
      ? "先为后续发展找个支点。"
      : `和 ${at(friend)} 相距较远，两边暂时不能互相接应。`)
  );
}

export function explain(g: Go, i: number | null) {
  if (i === null)
    return g.passes
      ? "连续两手停着，本局结束。"
      : "停一手，把选择权交给对方。再停就会结束。";
  const a = analyzeMove(g, i);
  if (a.error)
    return (
      a.error +
      (a.error.includes("打劫")
        ? "。先在别处交换，等局面改变再看能否提回。"
        : a.error.includes("禁入")
          ? "。这里提不到对方的子，自己也没有气。"
          : "。")
    );
  const after = restorePosition(g);
  after.play(i);
  return explainResult(g, i, a, after);
}

export function explainResult(g: Go, i: number, a: MoveAnalysis, after: Go) {
  let text = purpose(g, i, a, after);
  if (a.liberties === 1) {
    const p = [...after.group(i).liberties][0];
    if (analyzeMove(after, p).captured.includes(i))
      text += `对方下 ${coord(p, g.n)} 就能提掉这 ${a.ownSize} 子。`;
    else text += "虽只剩一气，对方暂时不能直接提。";
  }
  return text;
}

export function observation(g: Go) {
  const p = g.history.at(-1)?.move;
  if (p === null) return "对方已经停了一手。还有能提的子或需要补的断点吗？";
  if (p === undefined)
    return "先找一个角。想一想，借助棋盘的两条边，围同样大的地方能省几颗子？";
  const last = coord(p, g.n),
    own = recent(g, g.turn);
  const touch = g.neighbors(p).find((q) => g.board[q] === g.turn);
  if (touch !== undefined)
    return `${last} 刚占了 ${coord(touch, g.n)} 的一口气。沿着这块棋数一数，往哪里长能多出气？`;
  const near = own.find((q) => distance(g, p, q) === 2);
  if (near !== undefined)
    return `看看 ${last} 和 ${coord(near, g.n)} 之间的空点。哪一方先占这里，会限制另一方的出路？`;
  const friend = recent(g, 3 - g.turn).find(
    (q) => q !== p && distance(g, p, q) <= 3,
  );
  if (friend !== undefined)
    return `从 ${coord(friend, g.n)} 到 ${last}，对方的棋已经连在一起了吗？沿横线和竖线找一条路。`;
  return `对方刚在${region(g, p)}下了 ${last}。你要跟过去，还是先占另一边？看看附近有没有只剩两气的棋。`;
}

// Name common opening points only in an unoccupied corner, never in a fight.
// Keep original move numbers and the full board for captures, passes and SGF setup.
export function latestPair(g: Go) {
  const last = g.history.length - 1;
  if (last < 0) return [];
  let other = last - 1;
  while (other >= 0 && g.history[other].color === g.history[last].color)
    other--;
  return other < 0 ? [last] : [other, last];
}

export function pairCommentary(g: Go) {
  if (!g.history.length) return commentary(g, -1);
  return latestPair(g)
    .map((index, order, pair) => {
      const previous = order ? g.history[pair[0]].move : null;
      const { move, color } = g.history[index];
      if (move === null) return moveLabel(g, index) + "棋停一手。";
      const before = beforeMove(g, index);
      const a = analyzeMove(before, move);
      const label = moveLabel(g, index, moveTerm(before, move, a));
      const zone = region(g, move);
      let effect = zone.endsWith("角")
        ? "抢占" + zone + "，借两条边围地"
        : zone.endsWith("边")
          ? "在" + zone + "落脚，沿边展开"
          : "走向中腹，争取向外发展的空间";
      if (a.captured.length)
        effect = "提掉" + a.captured.length + "子，腾出空间";
      else if (a.rescued.length)
        effect =
          "给" + a.rescued.length + "子补气，现在有" + a.liberties + "口气";
      else if (a.atari.length)
        effect = "打吃，" + side(3 - color) + "棋只剩一口气";
      else if (a.liberties === 1) effect = "落下后只剩一口气，容易被提";
      else if (a.connected > 1)
        effect = "连起" + a.connected + "块棋，合起来有" + a.liberties + "口气";
      else if (a.connected)
        effect = "接上同伴，这块棋有" + a.liberties + "口气";
      else if (
        before.neighbors(move).some((i) => before.board[i] === 3 - color)
      )
        effect = "贴住" + side(3 - color) + "棋，压缩它的气";
      else if (previous !== null && distance(g, move, previous) <= 3)
        effect = "靠近对方刚下的子，限制它向" + zone + "展开";
      else if (previous !== null && zone !== region(g, previous))
        effect = "没有跟着应，转到" + zone + "抢先落脚";
      return label + "　" + effect + "。";
    })
    .join("\n");
}

export function recordCommentary(g: Go) {
  const j = g.history.length - 1;
  const last = g.history[j]?.move;
  const prev = g.history[j - 1];
  const context =
    prev?.move != null
      ? "上手" + side(prev.color) + "棋在 " + coord(prev.move, g.n) + "。"
      : "";
  if (last != null && g.n >= 13 && j < 20) {
    const x = last % g.n,
      y = Math.floor(last / g.n);
    const dx = Math.min(x + 1, g.n - x),
      dy = Math.min(y + 1, g.n - y);
    if (
      [3, 4].includes(dx) &&
      [3, 4].includes(dy) &&
      !g.history[j].board.some((c, i) => c && distance(g, last, i) <= 5)
    ) {
      const point = dx === dy ? (dx === 4 ? "星位" : "三三") : "小目";
      const effect =
        point === "星位"
          ? "两边都能展开，角里还留着对手钻入的空间。"
          : point === "三三"
            ? "贴近两条边，容易守住角地，向外发展的空间较小。"
            : "一边靠近边线，另一边留出了向外发展的余地。";
      const prior = g.history[j].board.some(
        (c, i) => c && region(g, i) === region(g, last),
      );
      if (!prior)
        return (
          moveLabel(g, j, point) + "　占" + region(g, last) + "。" + effect
        );
    }
  }
  const line = commentary(g, j);
  return prev?.move != null && !line.includes(coord(prev.move, g.n))
    ? context + "\n" + line
    : line;
}

export function commentary(g: Go, index: number) {
  const h = g.history[index];
  if (!h) return "先选一个角或中腹落子。等对手回应，看看哪一边的空间变小了。";
  const before = beforeMove(g, index);
  const term =
    h.move === null
      ? "停一手"
      : moveTerm(before, h.move, analyzeMove(before, h.move));
  return `${moveLabel(g, index, term)}　${explain(before, h.move)}`;
}
function moveLabel(g: Go, index: number, term = "") {
  const h = g.history[index];
  return (
    `第 ${index + 1} 手 · ${side(h.color)}${h.move === null ? "" : coord(h.move, g.n)}` +
    (term ? "「" + term + "」" : "")
  );
}

export interface ResponsePlan {
  point?: number;
  text: string;
  threat?: number;
}

// Test every adjacent countercapture as well as extending. A move only
// counts as a rescue if the original chain still has at least two liberties.
function escape(g: Go, c: Group, preferred?: number | null) {
  const candidates = new Set(c.liberties);
  if (preferred != null) candidates.add(preferred);
  for (const p of c.stones)
    for (const q of g.neighbors(p)) {
      if (g.board[q] !== 3 - g.turn) continue;
      const enemy = g.group(q);
      if (enemy.liberties.size === 1) candidates.add([...enemy.liberties][0]);
    }
  let best: { point: number; score: number; text: string } | undefined;
  for (const point of candidates) {
    const copy = restorePosition(g);
    if (copy.play(point)) continue;
    const libs = copy.group(c.anchor).liberties.size;
    if (libs < 2 || copy.group(point).liberties.size === 1) continue;
    if (libs === 2 && ladderAttack(copy, c.anchor) !== undefined) continue;
    const taken = copy.captures[g.turn] - g.captures[g.turn];
    const score = (point === preferred ? 1000 : 0) + libs + taken;
    const method = taken
      ? `反提 ${taken} 子，`
      : copy.group(point).stones.size > c.stones.size + 1
        ? "接上同伴，"
        : "往外长一步，";
    if (!best || score > best.score)
      best = {
        point,
        score,
        text: `${method}${coord(c.anchor, g.n)} 这块棋就有 ${libs} 口气。`,
      };
  }
  return best;
}

export function responsePlan(g: Go, preferred?: number | null): ResponsePlan {
  if (g.ended || !g.history.length) return { text: "" };
  const at = (i: number) => coord(i, g.n);
  const last = g.history.at(-1)!.move;
  // Old ataris can stay on the board for dozens of turns. Only interrupt
  // this exchange for a fresh threat or one the searched line revisits.
  const adjacent = last === null ? [] : g.neighbors(last);
  const urgent = danger(g).filter(
    (c) =>
      last === null ||
      c.stones.has(last) ||
      (c.color === g.turn && adjacent.some((p) => c.stones.has(p))) ||
      (preferred != null && c.liberties.has(preferred)),
  );
  const own = urgent.filter((c) => c.color === g.turn);
  for (const c of own) {
    const save = escape(g, c, preferred);
    if (!save) continue;
    const p = [...c.liberties][0];
    const skip = restorePosition(g);
    const canShow =
      !g.passes &&
      !skip.play(null) &&
      analyzeMove(skip, p).captured.includes(c.anchor);
    return {
      point: save.point,
      text: save.text,
      threat: canShow ? p : undefined,
    };
  }
  for (const c of urgent) {
    if (c.color === g.turn) continue;
    const point = [...c.liberties][0],
      move = analyzeMove(g, point);
    if (move.captured.includes(c.anchor) && move.liberties > 1)
      return {
        point,
        text: `趁 ${at(c.anchor)} 还没逃出，提掉 ${move.captured.length} 子。`,
      };
  }
  if (last !== null && g.board[last] === 3 - g.turn) {
    const attack = ladderAttack(g, last);
    if (
      attack !== undefined &&
      (preferred === undefined || preferred === attack)
    )
      return {
        point: attack,
        text: `可以试试征子。先在 ${at(attack)} 打吃 ${at(last)} 这块棋。它每逃一步，就接着紧一口气，别让它接到同伴。`,
      };
  }
  if (preferred != null) {
    const a = analyzeMove(g, preferred);
    if (!a.error) {
      const near = recent(g, 3 - g.turn).find(
        (q) => distance(g, q, preferred) === 2,
      );
      if (
        near !== undefined &&
        g.neighbors(preferred).every((p) => !g.board[p]) &&
        a.liberties >= 3
      ) {
        const gap = g
          .neighbors(preferred)
          .find((p) => g.neighbors(near).includes(p) && !g.board[p]);
        if (gap !== undefined)
          return {
            point: preferred,
            text: `靠近 ${at(near)}，争取 ${at(gap)} 一带的空间。`,
          };
      }
      return { point: preferred, text: explain(g, preferred) };
    }
  }
  if (own.length)
    return {
      text:
        at(own[0].anchor) +
        " 只剩一气，暂时没找到能安全脱身的走法。先看看别处有没有机会。",
    };
  if (last == null || preferred === null)
    return { text: "先检查能否提子、补断。确认没有要紧处再考虑停手。" };
  // In local play or replay there may be no stored search result. Look for
  // a concrete connection or extension near the last exchange, never peek
  // at the next recorded move.
  const ours = recent(g, g.turn);
  const target =
    adjacent.find((p) => g.board[p] === g.turn) ??
    ours.find((p) => distance(g, last, p) === 2) ??
    ours[0];
  if (target !== undefined) {
    const chain = g.group(target);
    if (chain.liberties.size === 1)
      return {
        text: `${at(target)} 仍只剩一气。点「谁有危险」可以看它的出路。`,
      };
    if (chain.liberties.size <= 8) {
      for (const point of chain.liberties) {
        const a = analyzeMove(g, point);
        if (
          distance(g, last, point) <= 3 &&
          !a.error &&
          a.connected >= 2 &&
          a.liberties >= 3
        )
          return { point, text: explain(g, point) };
      }
      if (chain.liberties.size === 2 && distance(g, last, target) <= 3) {
        for (const point of chain.liberties) {
          const a = analyzeMove(g, point);
          if (!a.error && a.liberties > chain.liberties.size)
            return {
              point,
              text: `让 ${at(target)} 从两气增加到 ${a.liberties} 气，给自己留条出路。`,
            };
        }
      }
    }
    if (distance(g, last, target) <= 2)
      return {
        text: `先数 ${at(target)} 的 ${chain.liberties.size} 口气，再看哪条路能接回同伴。`,
      };
    if (region(g, last) === region(g, target))
      return {
        text: `看看 ${at(target)} 和 ${at(last)} 之间，哪一方更容易接上同伴。`,
      };
    return {
      text: `${at(target)} 暂时没有被打吃。可以比较跟到${region(g, last)}和继续在${region(g, target)}发展。`,
    };
  }
  return { text: `可以靠近 ${at(last)} 限制它，也可先找一处空角落脚。` };
}

export function turnLesson(g: Go, bot: boolean, preferred?: number | null) {
  const j = g.history.length - 1;
  const last = g.history[j];
  const pair = bot && j > 0 && last.color === 2 && g.history[j - 1].color === 1;
  const mine = g.history[j - 1]?.move;
  let heading = "";
  if (pair) {
    let effect = "停一手";
    let term = "";
    if (mine !== null) {
      const before = beforeMove(g, j - 1),
        a = analyzeMove(before, mine);
      term = moveTerm(before, mine, a);
      effect = a.captured.length
        ? `提掉 ${a.captured.length} 子`
        : a.rescued.length
          ? `给 ${a.rescued.length} 子补气`
          : a.atari.length
            ? "打吃白棋"
            : a.connected > 1
              ? `连起 ${a.connected} 块棋`
              : region(g, mine);
    }
    heading = `${moveLabel(g, j - 1, term)}　${effect}\n`;
  }
  const plan: ResponsePlan =
    bot && g.turn === 2 ? { text: "" } : responsePlan(g, preferred);
  const who = bot ? "你" : side(g.turn) + "棋";
  const answer =
    plan.point !== undefined
      ? `${who}可试 ${coord(plan.point, g.n)}，${plan.text}`
      : plan.text;
  const context = heading + commentary(g, j);
  return {
    context,
    text: context + (answer ? "\n" + answer : ""),
    plan,
  };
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
        title: `下一手被提 ${lost} 子`,
        course: 31,
        step: 0,
      });
    else if (taken > 0)
      moments.push({
        index: i,
        title: `提掉 ${taken} 子`,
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
