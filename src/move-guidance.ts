import { analyzeMove, type Go, type MoveAnalysis } from "./engine";
import { coord } from "./position";

// Describe verifiable effects first. A shape alone cannot establish the player's intent.
export function moveTerm(g: Go, i: number, a: MoveAnalysis): string {
  if (a.error) return "";
  if (a.captured.length) return a.rescued.length ? "反提" : "提子";
  if (a.atari.length) {
    const group = g.group(a.atari[0]);
    return a.atari.some((p) => !group.stones.has(p)) ? "双打吃" : "打吃";
  }
  if (a.liberties === 1) return "自紧气";
  if (a.connected > 1) return "连接";
  if (a.rescued.length) return "逃子";
  if (a.connected)
    return g.neighbors(i).some((p) => g.board[p] === 3 - g.turn) ? "" : "长";
  if (g.neighbors(i).some((p) => g.board[p] === 3 - g.turn)) return "靠";
  const x = i % g.n,
    y = Math.floor(i / g.n);
  const dx = Math.min(x + 1, g.n - x),
    dy = Math.min(y + 1, g.n - y);
  if (x === y && 2 * x === g.n - 1) return "天元";
  if (g.n >= 13) {
    if (dx === 4 && dy === 4) return "星位";
    if (dx === 3 && dy === 3) return "三三";
    if (dx + dy === 7 && Math.min(dx, dy) === 3) return "小目";
  }
  // Only name an unambiguous, unobstructed shape with the last friendly stone.
  const previous = g.history.at(-2);
  if (
    previous?.move != null &&
    previous.color === g.turn &&
    g.board[previous.move] === g.turn
  ) {
    const px = previous.move % g.n,
      py = Math.floor(previous.move / g.n);
    const dx = Math.abs(x - px),
      dy = Math.abs(y - py);
    if (dx + dy > 3) return "";
    for (let row = Math.min(y, py); row <= Math.max(y, py); row++) {
      for (let col = Math.min(x, px); col <= Math.max(x, px); col++) {
        const p = row * g.n + col;
        if (p !== previous.move && g.board[p]) return "";
      }
    }
    if (dx === 1 && dy === 1) return "尖";
    if (dx + dy === 2) return "一间跳";
    if (dx * dy === 2) return "小飞";
  }
  return "";
}

export type MoveRisk = { reply: number; message: string };
export function immediateRisk(
  g: Go,
  point: number,
  after: Go,
  a: MoveAnalysis,
): MoveRisk | undefined {
  if (a.error) return;
  const at = (p: number) => coord(p, g.n);
  function capture(anchor: number) {
    const chain = after.group(anchor);
    if (chain.liberties.size !== 1) return;
    const [reply] = chain.liberties;
    if (!analyzeMove(after, reply).captured.includes(anchor)) return;
    return {
      reply,
      message:
        (anchor === point
          ? "这手下完只剩一口气。"
          : at(anchor) + " 这块棋仍只剩一口气。") +
        "对方下 " +
        at(reply) +
        " 能提掉 " +
        chain.stones.size +
        " 子。",
    };
  }
  // Ko recapture can be illegal. Also avoid blocking a capture or a forcing exchange.
  if (a.captured.length || a.atari.length) return;
  if (a.liberties === 1) {
    const risk = capture(point);
    if (risk) return risk;
  }
  const last = g.history.at(-1)?.move;
  if (last == null) return;
  for (const adj of g.neighbors(last)) {
    if (g.board[adj] !== g.turn) continue;
    const old = g.group(adj);
    if (old.liberties.size !== 1) continue;
    const [escape] = old.liberties;
    if (point === escape || analyzeMove(g, escape).liberties < 2) continue;
    const risk = capture(adj);
    if (risk) return risk;
  }
}

export const moveTerms: Record<string, string> = {
  打吃: "把对方一块棋逼到只剩一口气。对方需要判断能不能逃、接，或者反提。",
  双打吃:
    "一手同时让对方两块或更多分开的棋都只剩一口气。看对方能否同时救下它们。",
  提子: "填掉对方最后一口气，把没气的棋子从棋盘上拿走。",
  反提: "自己的棋正被打吃，先提掉对方的棋，让自己的棋重新有气。",
  自紧气: "这手下完，自己的棋块只剩一口气。要检查对方下一手能否提掉它。",
  连接: "把原本分开的同色棋块连成一块。它们现在共用所有的气。",
  逃子: "让原本只剩一口气的棋块增加气，暂时脱离被提的危险。",
  长: "紧挨着己方棋子向外走一步。落下的子和原来的棋块共用气。",
  靠: "下在对方棋子的上下左右，直接占住它的一口气。",
  天元: "棋盘正中央的交叉点。",
  星位: "这里指角上从两条边数都在第四线的位置，便于向两边发展。",
  三三: "从角上两条边各数第三线的交叉点。离边近，容易围住角地。",
  小目: "角上一边第三线、另一边第四线的交叉点，兼顾守角和向边上展开。",
  尖: "和己方一颗棋斜着相邻。两子有两个相连的方向，目前还没有共用气。",
  一间跳:
    "和己方棋子在同一直线上，中间隔一个空点。前进较快，要留意对方从中间切断。",
  小飞: "与己方棋子横二竖一或横一竖二，像马走日。两颗子相互照应，还没有实连。",
  停一手: "本手放弃落子，让对方继续走。双方连续停一手，本局结束。",
};
