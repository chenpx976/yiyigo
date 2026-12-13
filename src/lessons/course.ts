import { Go } from "../engine";
import { coord } from "../position";
import type { Problem, CourseLesson } from "./schema";
import { small } from "./small";
import { middle } from "./middle";
import { large } from "./large";

export const chapters = [
  { start: 1, title: "第一盘棋" },
  { start: 7, title: "局部战斗" },
  { start: 13, title: "离开局部" },
  { start: 19, title: "看清全盘" },
  { start: 27, title: "读谱与复盘" },
];

export const course: CourseLesson[] = [...small, ...middle, ...large].map(
  (lesson, i) => {
    const id = i + 1;
    return {
      ...lesson,
      id,
      n: id <= 12 || (id >= 27 && id <= 29) ? 9 : id <= 18 ? 13 : 19,
      match: [6, 12, 18, 26].includes(id),
    };
  },
);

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
export function position(n: number, p: Problem) {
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
