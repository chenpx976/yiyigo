import type { Advice } from "./kata";

const duration = (ms: number) => (ms < 1 ? "<1 ms" : Math.round(ms) + " ms");
export function metrics(data: Advice, turn: number) {
  const { timing, visits, searchMs, engine, backend } = data;
  if (!timing) return;
  const rate =
    visits && searchMs && searchMs > 0
      ? ((1000 * visits) / searchMs).toFixed(1)
      : "—";
  const mode = { quick: "快速", standard: "标准", deep: "深入" }[timing.depth];
  const model =
    engine === "local" ? "规则" : engine === "rave" ? "RAVE" : engine;
  const info = [
    timing.size + " 路",
    engine === "local" ? "" : mode,
    data.budget
      ? `动态预算 ${data.budget.visits} 次 / ${duration(data.budget.ms)}`
      : "",
    backend && timing.reused ? "复用模型" : "",
    timing.loadMs >= 1
      ? "加载 " + duration(timing.loadMs).replace(" ", "\u00a0")
      : "",
  ]
    .filter(Boolean)
    .join(" · ");
  return {
    title: [
      "第 " + turn + " 手",
      model,
      backend,
      timing.size + " 路",
      engine === "local" ? "" : mode,
    ]
      .filter(Boolean)
      .join(" · "),
    info,
    values: [duration(timing.thinkMs), visits?.toString() ?? "—", rate],
    search:
      searchMs === undefined
        ? "本次没有执行树搜索。"
        : "搜索阶段 " +
          duration(searchMs) +
          "，速度按搜索次数除以搜索阶段耗时计算。思考时间包含局面评估，不含模型加载。",
  };
}
