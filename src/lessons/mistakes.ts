import { analyzeMove, type Go } from "../engine";
import { coord, groups, restorePosition } from "../position";
import { indexOfPoint, tokens } from "./course";
import type { Ink } from "./guides";
import type { Problem } from "./schema";

export type ReviewFrame = {
  game: Go;
  text: string;
  marks: Partial<Record<Ink, string>>;
};
const stones = (game: Go, points: Iterable<number>, symbol: string) =>
  [...points]
    .slice(0, 8)
    .map((i) => coord(i, game.n) + ":" + symbol)
    .join(" ");
const color = (n: number) => (n === 1 ? "黑" : "白");

export function explainChoice(
  game: Go,
  id: number,
  step: number,
  p: Problem,
): ReviewFrame {
  const last = game.history.at(-1)?.move;
  const marks: ReviewFrame["marks"] = {};
  if (last != null) marks.blue = coord(last, game.n) + ":△";
  let text = p.hint;
  if (id === 2) {
    const block = groups(game)[0];
    marks.blue = stones(game, block.stones, "△");
    marks.green = Array.from(
      block.liberties,
      (i, j) => coord(i, game.n) + ":" + (j + 1),
    ).join(" ");
    text = "逐个数绿圈里的气。D6 挨着两颗黑子，仍然只算一口。";
  } else if (id === 4 && step === 2) {
    marks.blue = "E1:△ E2:△ E3:△ E4:△ E5:△";
    text = "左侧四列共 36 点。别漏掉中线上标三角的五颗黑子。";
  } else if ((id === 4 || id === 24) && step === 3) {
    text =
      "填完最后一个公点，黑盘面只多 1 点。白还有 7.5 点贴目，先抵消这 1 点。";
  } else if (id === 24) {
    marks.green = "B2:A S2:B";
    marks.gold = "G16:□";
    text =
      "两角的空一样多，但上边方框处还没围住。再算上活子和贴目，单凭两角无法判胜负。";
  } else if (id === 12) {
    marks.blue = "H5:△ H6:△";
    marks.red = "G5:□";
    text = "白 G5 还在盘上。黑 H5 向上长，和 H6 共用三口气。";
  } else if (id === 39) {
    text = "三角是上一手黑棋。双方交替落子，接下来该换颜色了。";
  } else if (id === 28) {
    text =
      "三角是上一图最后一手白 10。下一图从 1 编起，全局手数仍要接着 10 往下数。";
  } else if (id === 30 || id === 38) {
    text = "棋盘只显示摆到这里的局面。" + p.hint;
  }
  return { game, text, marks };
}

// Only illustrate a reply when the local consequence or the exercise makes it relevant.
function findReply(
  game: Go,
  p: Problem,
  key: string,
  id: number,
  step: number,
  targets: number[],
) {
  const scripted = tokens(p.wrong?.[key])[0];
  if (scripted) return indexOfPoint(scripted, game.n);
  if (id === 17 && (step === 0 || step === 3)) {
    const connect = indexOfPoint(step === 0 ? "A5" : "N5", game.n);
    if (analyzeMove(game, connect).connected >= 2) return connect;
  }
  const threats = groups(game).filter((g) => g.liberties.size === 1);
  const captures = threats
    .filter((g) => g.color !== game.turn)
    .sort((a, b) => b.stones.size - a.stones.size);
  for (const g of captures) {
    const i = [...g.liberties][0];
    if (!analyzeMove(game, i).error) return i;
  }
  for (const i of targets) {
    const a = analyzeMove(game, i);
    if (a.error) continue;
    if (a.liberties === 1 && id !== 1) continue;
    if (a.rescued.length || a.connected > 1 || a.atari.length) return i;
    if (
      [
        1, 5, 6, 7, 9, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26,
        31, 33, 34, 36, 37, 39,
      ].includes(id)
    )
      return i;
  }
  for (const g of threats) {
    if (g.color !== game.turn) continue;
    const i = [...g.liberties][0];
    if (analyzeMove(game, i).rescued.length) return i;
  }
}

export function mistakeFrames(
  initial: Go,
  game: Go,
  p: Problem,
  key: string,
  id: number,
  step: number,
  error: string | null,
): ReviewFrame[] {
  if (p.choices) return [explainChoice(initial, id, step, p)];
  const i = indexOfPoint(key, game.n);
  const red = key + ":×";
  if (error) {
    const ko = error.includes("打劫");
    return [
      {
        game: initial,
        text: ko
          ? "在 " + key + " 立即回提会重复之前的盘面，先到别处找劫材。"
          : "在 " + key + " 落子后既没气，也提不掉对方，不能下在这里。",
        marks: { red, blue: ko ? "" : stones(game, game.neighbors(i), "△") },
      },
    ];
  }
  if (p.kind === "point") {
    const count = game.group(i).liberties.size;
    const inspect =
      game.board[i] && [2, 12, 18, 23, 29, 30, 35, 37].includes(id);
    const fact = inspect
      ? key +
        " 的" +
        color(game.board[i]) +
        "棋有 " +
        game.group(i).stones.size +
        " 子、" +
        count +
        " 气。"
      : key + (game.board[i] ? " 已经有子。" : " 是空点。");
    return [
      {
        game: initial,
        text: fact + p.hint,
        marks: {
          red,
          green:
            inspect && count <= 6
              ? stones(game, game.group(i).liberties, "○")
              : "",
        },
      },
    ];
  }
  const targets = Object.keys(p.answers)
    .filter((t) => t !== "pass")
    .map((t) => indexOfPoint(t, game.n));
  const first: ReviewFrame = {
    game,
    text: "你下在 " + key + "。" + p.hint,
    marks: { red: key + ":1" },
  };
  if (p.kind === "illegal") {
    first.text =
      "这手合法，落子后还有 " +
      game.group(i).liberties.size +
      " 口气。" +
      p.hint;
    if (game.group(i).liberties.size <= 8)
      first.marks.green = stones(game, game.group(i).liberties, "○");
    return [first];
  }
  if (!targets.length) {
    first.text =
      "边界已定。继续往自己的空里填子，空点换成棋子，面积不会增加。双方可以停一手。";
    return [first];
  }
  const record =
    id === 27 || id === 38 || (id === 29 && step >= 2) || id === 30;
  const reply = record ? undefined : findReply(game, p, key, id, step, targets);
  if (reply === undefined) {
    const target = coord(targets[0], game.n);
    first.text = record
      ? "你摆在 " + key + "。对照棋谱，检查列和行。"
      : first.text;
    if (!record) {
      const blocked = analyzeMove(game, targets[0]);
      if (
        blocked.error?.includes("禁入") &&
        game
          .neighbors(targets[0])
          .some(
            (x) =>
              game.board[x] === game.turn && game.group(x).liberties.size === 1,
          )
      ) {
        first.marks.gold = target + ":□";
        first.text =
          "对方还有最后一气。虽然在方框里自填会没气，但这手还没有把棋提走。";
      }
    }
    return [
      first,
      {
        game: initial,
        marks: { red, green: target + ":○" },
        text: record
          ? "红叉是你摆的位置，绿圈 " + target + " 是原谱落点。"
          : "红叉是你的落点，绿圈是一种符合题意的走法。" + p.hint,
      },
    ];
  }
  const after = restorePosition(game);
  const result = analyzeMove(game, reply);
  if (after.play(reply)) return [first];
  const where = coord(reply, game.n),
    who = color(game.turn);
  const affected = result.captured.length ? result.captured : result.rescued;
  first.marks.gold = where + ":□";
  if (affected.length)
    first.marks.blue = stones(
      game,
      affected.filter((x) => x !== i),
      "△",
    );
  const risk = result.captured.length
    ? "被围的" + color(initial.turn) + "棋只剩 " + where + " 一气。"
    : result.rescued.length
      ? who + "棋还留着 " + where + " 这一口气。"
      : where + " 还空着。";
  first.text = "你下在 " + key + "。" + risk + "看" + who + "棋怎么应。";
  const second: ReviewFrame = {
    game: after,
    text: "",
    marks: { blue: where + ":2" },
  };
  let effect = "";
  if (result.captured.length) {
    second.marks.red = stones(game, result.captured, "×");
    effect = "提走 " + result.captured.length + " 子，红叉处的棋已离盘。";
  } else if (result.rescued.length || result.connected >= 2) {
    if (result.liberties <= 5)
      second.marks.green = stones(after, after.group(reply).liberties, "○");
    effect =
      (result.rescued.length ? "从打吃中逃出" : "把断开的棋连起来") +
      "，现在整块有 " +
      result.liberties +
      " 口气。";
    if (id === 36 || id === 9) effect += "回去试试从另一边堵住它。";
    if (id === 35 && step === 1 && where === "C3")
      effect = "黑把劫补上了。劫材要能迫使黑在别处应手。";
  } else if (result.atari.length) {
    second.marks.red = stones(after, result.atari, "△");
    effect = "打吃三角标出的棋，下一手就能威胁提子。";
  } else {
    effect = "对方占住这个点，你已经不能在这里完成题目的目标。";
    if (
      id === 5 ||
      (id === 6 && step === 2) ||
      id === 17 ||
      id === 24 ||
      (id === 25 && step === 1)
    )
      effect = "公点被对方抢走，按面积计分，这一子算在对方名下。";
    if (
      (id === 6 && step === 0) ||
      (id === 13 && step === 3) ||
      (id === 15 && step === 2) ||
      id === 19 ||
      id === 39 ||
      (id === 26 && step === 0)
    )
      effect =
        "对方先占了这个位置。换个开局也可以，这题练的是指定的落点。" + p.hint;
    if (id === 14)
      effect =
        step === 0
          ? "白抢先挂角，黑失去了沿下边小飞守角的机会。"
          : step === 1
            ? "白小飞守角，黑不能再从这一侧挂角。"
            : "白占了拆二的位置，黑沿这条边展开的空间变小了。";
    if (id === 13 && step < 3)
      effect = "对方占了缺口，你已经不能用一子封住这块空。";
    if ((id === 15 && step === 1) || (id === 23 && step === 3))
      effect = "对方占住断点，两边的棋暂时不能直接相连。";
    if (id === 20)
      effect =
        step === 0
          ? "角里的三三被黑占了，白失去了直接点入的机会。"
          : "白沿着你没挡住的一边伸出去。" + p.hint;
    if (id === 34)
      effect = "白先占了封锁点。原来打算用来罩住白棋的路被拆开了。";
    if (id === 16 || id === 21 || id === 22)
      effect = "对方抢先占住这条路线。" + p.hint;
    if (id === 1 || id === 9 || id === 36) {
      effect =
        "这块棋现在有 " +
        result.liberties +
        " 口气。" +
        (result.liberties === 1
          ? "仍被打吃，但你没能一手提掉它。"
          : "观察它从哪边伸了出去。");
      second.marks.green = stones(after, after.group(reply).liberties, "○");
    } else if (id === 33) effect = "占住分眼要点。黑不能再用这一手把眼区隔开。";
    else if ((id === 25 && step === 0) || (id === 26 && step === 2))
      effect = "抢到边界上的点，黑不能再在这里封住缺口。";
  }
  second.text = who + "可以应在 " + where + "。" + effect;
  return [first, second];
}
