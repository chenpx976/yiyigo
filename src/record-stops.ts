import { analyzeMove, gameFromKifu, type Kifu } from "./engine";

// One representative move per local fight. Include the opening and end even in quiet games.
export function recordStops(record: Kifu) {
  const g = gameFromKifu(record);
  const stops = new Map<number, string>();
  let last = 0,
    weight = 0;
  for (const [j, { i, color }] of record.moves.entries()) {
    g.turn = color;
    const a = i === null ? null : analyzeMove(g, i);
    const score = a
      ? a.captured.length
        ? 4 + a.captured.length
        : a.rescued.length
          ? 4
          : a.atari.length
            ? 3
            : a.connected > 1
              ? 2
              : 0
      : 0;
    const number = j + 1;
    if (score && (number - last >= 8 || score > weight)) {
      if (number - last < 8) stops.delete(last);
      stops.set(
        number,
        score > 4
          ? "提子"
          : score === 4
            ? "救棋"
            : score === 3
              ? "打吃"
              : "连接",
      );
      last = number;
      weight = score;
    }
    g.play(i, color);
  }
  for (let i = 1; i <= record.moves.length; i += 24) {
    if (![...stops.keys()].some((n) => Math.abs(n - i) < 12))
      stops.set(i, "全局观察");
  }
  if (record.moves.length) {
    if (!stops.has(1)) stops.set(1, "开局");
    if (!stops.has(record.moves.length)) stops.set(record.moves.length, "收尾");
  }
  return new Map([...stops].sort(([a], [b]) => a - b));
}
