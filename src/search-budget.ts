import type { Depth, Network } from "./kata";

export type Budget = { visits: number; ms: number };

// Use only this search's actual leaf batches. Recreated workers, backend
// changes and different board sizes need neither a warm-up nor a stored profile.
export function adaptiveBudget(
  base: Budget,
  model: Network,
  depth: Depth,
  bot: boolean,
) {
  const factor = depth === "quick" ? 0.5 : depth === "standard" ? 0.65 : 0.8;
  const ms = Math.round(base.ms * factor);
  const max =
    depth === "quick" || model === "b6" || (!bot && depth === "standard")
      ? base.visits
      : Math.min(512, Math.floor(base.visits * 1.5));
  const budget = { visits: base.visits, ms };
  let cost = 0;
  return {
    budget,
    update(completed: number, leaves: number, elapsed: number) {
      if (leaves === 0 || elapsed <= 0 || !Number.isFinite(elapsed)) return;
      const sample = elapsed / leaves;
      // React faster to a slowdown than to a transient speedup.
      const weight = sample > cost ? 0.6 : 0.25;
      cost = cost ? cost + (sample - cost) * weight : sample;
      budget.visits = Math.max(
        completed,
        Math.min(max, Math.floor((ms * 0.9) / cost)),
      );
    },
  };
}
