import { Go } from "../engine";
import { coord } from "../position";
import type { Problem, CourseLesson } from "./schema";
import { firstLook, escape, tiger, direction, compare } from "./foundations";
import { small, eyeSpace, net, koFight } from "./small";
import { middle } from "./middle";
import { large } from "./large";

export function indexOfPoint(key: string, n: number) {
  const x = "ABCDEFGHJKLMNOPQRST".indexOf(key[0]),
    y = n - Number(key.slice(1));
  if (x < 0 || x >= n || !Number.isInteger(y) || y < 0 || y >= n)
    throw Error("棋盘坐标无效 " + key);
  return y * n + x;
}
export function tokens(line = "") {
  return line.trim() ? line.trim().split(/\s+/) : [];
}
export function playKey(game: Go, key: string) {
  return game.play(key === "pass" ? null : indexOfPoint(key, game.n));
}
export function position(n: number, p: Pick<Problem, "black" | "white" | "turn" | "prefix">) {
  const game = new Go(n);
  for (const color of [1, 2] as const)
    for (const key of tokens(color === 1 ? p.black : p.white)) {
      const i = indexOfPoint(key, n);
      if (game.board[i]) throw Error("重复摆子 " + key);
      game.board[i] = color;
    }
  if (p.turn === "W") game.turn = 2;
  for (const key of tokens(p.prefix)) {
    const error = playKey(game, key);
    if (error) throw Error(key + " " + error);
  }
  return game;
}

export function describeMove(game: Go) {
  const h = game.history.at(-1);
  if (!h) return "";
  const who = h.color === 1 ? "黑" : "白";
  if (h.move === null) return who + "停一手。";
  const taken = game.captures[h.color] - h.captures[h.color];
  return (
    who +
    " " +
    coord(h.move, game.n) +
    (taken ? " 提走 " + taken + " 子，" : "，") +
    "这块棋有 " +
    game.group(h.move).liberties.size +
    " 口气。"
  );
}

// Mini-Go, 1987-10-31. Source and credits in public/games/SOURCES.txt.
export const readingLine = tokens(
  "E5 C7 C5 E7 E3 G6 F6 G7 F7 F8 G8 H8 E8 G9 D7 D8 E6 E9 G5 C6",
);
export const reading: Problem[] = readingLine.map((move, i) => ({
  black: "",
  white: "",
  prefix: readingLine.slice(0, i).join(" "),
  ask:
    "对照下方棋谱，摆出第 " +
    (i + 1) +
    " 手。" +
    (i === 13 ? "留意哪颗黑子消失了。" : ""),
  hint: "奇数黑先，偶数白应。横向跳过 I，数字从下往上数。",
  answers: {
    [move]: i === 13 ? "白 G9 占住最后一气，黑 G8 被提。" : "与实战一致。",
  },
}));
reading.push({
  black: "",
  white: "",
  prefix: readingLine.join(" "),
  ask: "田以生执黑，仓桥正行执白。原谱 KM[5.5]、RE[B+9.5]，结果如何？",
  choices: ["黑胜 4 目", "黑胜 9.5 目", "白胜 9.5 目"],
  answers: { "黑胜 9.5 目": "RE 已经是最终结果，无需再减一次贴目。" },
  hint: "B 代表黑方。KM 记录贴目。",
});

// IDs are permanent save keys. Chapters control both numbering and next lesson.
export const chapters = [
  { title: "9 路 · 认识棋盘", ids: [39, 1, 2, 31, 3] },
  { title: "9 路 · 下完第一盘", ids: [4, 5, 6, 27] },
  { title: "9 路 · 连接与吃子", ids: [7, 32, 9, 34, 10] },
  { title: "9 路 · 死活与劫争", ids: [8, 33, 11, 35, 12, 28] },
  { title: "13 路 · 从局部到全局", ids: [13, 14, 36, 15, 16, 17, 18, 29] },
  { title: "19 路 · 布局与攻防", ids: [19, 20, 21, 22, 23] },
  { title: "19 路 · 收官与整局", ids: [24, 37, 25, 26] },
  { title: "读谱与复盘 · 毕业练习", ids: [30, 38] },
];
export const order = chapters.flatMap((c) => c.ids);
export const course: CourseLesson[] = [
  ...small,
  ...middle,
  ...large,
  escape,
  tiger,
  eyeSpace,
  net,
  koFight,
  direction,
  compare,
  { title: "连续摆谱与判胜负", problems: reading },
  firstLook,
].map((lesson, i) => {
  const id = i + 1;
  const n =
    (id >= 13 && id <= 18) || id === 36
      ? 13
      : (id >= 19 && id <= 26) || id === 30 || id === 37
        ? 19
        : 9;
  return { ...lesson, id, n, match: [6, 12, 18, 26].includes(id) };
});

// Each shortcut points to the existing lesson and its one-based exercise number.
export const topics: { title: string; entries: [string, number, number][] }[] =
  [
    {
      title: "数气、吃子与逃跑",
      entries: [
        ["认识棋盘", 39, 1],
        ["数气", 2, 1],
        ["提子", 1, 1],
        ["打吃", 2, 2],
        ["逃子", 31, 1],
        ["互相打吃", 12, 1],
        ["禁入点", 3, 1],
      ],
    },
    {
      title: "连接与吃子手筋",
      entries: [
        ["连接", 7, 1],
        ["切断", 7, 2],
        ["双打吃", 7, 3],
        ["征子", 9, 1],
        ["引征", 9, 4],
        ["虎口", 32, 1],
        ["关门吃", 34, 4],
        ["枷吃", 34, 1],
        ["倒扑", 10, 1],
        ["接不归", 10, 3],
        ["弃子", 10, 4],
      ],
    },
    {
      title: "死活与对杀",
      entries: [
        ["两眼活棋", 4, 1],
        ["假眼", 8, 1],
        ["分眼", 33, 1],
        ["双活", 11, 3],
        ["对杀", 11, 1],
        ["打劫", 3, 3],
        ["找劫材", 35, 1],
      ],
    },
    {
      title: "布局与中盘",
      entries: [
        ["金角银边", 13, 1],
        ["小飞挂角", 14, 2],
        ["拆二", 14, 3],
        ["打吃方向", 36, 1],
        ["脱先", 15, 3],
        ["点三三", 20, 1],
        ["厚势", 21, 3],
        ["打入", 22, 1],
        ["侵消", 22, 3],
        ["救弱棋", 23, 2],
      ],
    },
    {
      title: "官子、胜负与读谱",
      entries: [
        ["先手官子", 17, 1],
        ["官子大小", 37, 1],
        ["单官", 25, 2],
        ["贴目", 4, 4],
        ["让子谱", 27, 4],
        ["变化图", 29, 2],
        ["读懂结果", 30, 4],
        ["摆谱", 38, 1],
      ],
    },
  ];
