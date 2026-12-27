import type { Profile } from "./preferences";
import type { Advice, Level } from "./kata";
import type { Go } from "./engine";

export type Role = "points" | "lesson" | "deep";
export type Plan = Record<Role, Profile>;
export const presets = {
  smooth: {
    points: { level: "b6", depth: "quick" },
    lesson: { level: "b6", depth: "quick" },
    deep: { level: "b10", depth: "standard" },
  },
  balanced: {
    points: { level: "b10", depth: "quick" },
    lesson: { level: "b10", depth: "standard" },
    deep: { level: "b15", depth: "deep" },
  },
  pro: {
    points: { level: "b10", depth: "quick" },
    lesson: { level: "b15", depth: "standard" },
    deep: { level: "b20", depth: "deep" },
  },
} satisfies Record<string, Plan>;
export const same = (a: Profile, b: Profile) =>
  a.level === b.level && a.depth === b.depth;
export function covers(profile: Profile, target: Profile) {
  if (same(profile, target)) return true;
  const size = (level: Level) =>
    level.startsWith("b") ? Number(level.slice(1)) : 0;
  const depth = { quick: 1, standard: 2, deep: 3 };
  return (
    size(target.level) > 0 &&
    size(profile.level) >= size(target.level) &&
    depth[profile.depth] >= depth[target.depth]
  );
}
export function analysisKey(
  g: Go,
  komi: number,
  profile: Profile,
  played?: number | null,
) {
  // Include setup stones, move history (ko), side to play and comparison target.
  return JSON.stringify([
    profile.level,
    profile.depth,
    komi,
    played === undefined ? "next" : played,
    g.n,
    g.turn,
    g.passes,
    g.captures,
    g.board,
    g.history[0]?.board,
    g.history.map((h) => [h.color, h.move]),
  ]);
}
export class AdviceCache {
  private entries = new Map<string, Advice>();
  get(key: string) {
    return this.entries.get(key);
  }
  put(key: string, data: Advice) {
    if (data.warning) return;
    this.entries.set(key, data);
    if (this.entries.size > 16)
      this.entries.delete(this.entries.keys().next().value!);
  }
}

// Two alternating small networks can stay warm. Keep a large b20 session alone.
export class EnginePool {
  private idle = new Map<
    Level,
    { worker: Worker; timer: ReturnType<typeof setTimeout> }
  >();
  private models = new WeakMap<Worker, Level>();
  constructor(private create: () => Worker) {}
  private evict(level: Level) {
    const slot = this.idle.get(level);
    if (slot) {
      clearTimeout(slot.timer);
      slot.worker.terminate();
      this.idle.delete(level);
    }
  }
  take = (level: Level) => {
    const slot = this.idle.get(level);
    if (slot) {
      clearTimeout(slot.timer);
      this.idle.delete(level);
      return slot.worker;
    }
    if (level === "b20") this.clear();
    else {
      this.evict("b20");
      if (this.idle.size >= 2) this.evict(this.idle.keys().next().value!);
    }
    const worker = this.create();
    this.models.set(worker, level);
    return worker;
  };
  release = (worker: Worker) => {
    worker.onmessage = worker.onerror = null;
    const level = this.models.get(worker);
    if (!level || document.hidden) {
      worker.terminate();
      return;
    }
    this.evict(level);
    if (level === "b20") this.clear();
    else this.evict("b20");
    if (this.idle.size >= 2) this.evict(this.idle.keys().next().value!);
    const timer = setTimeout(
      () => this.evict(level),
      level === "b20" ? 15000 : 60000,
    );
    this.idle.set(level, { worker, timer });
  };
  clear() {
    for (const level of this.idle.keys()) this.evict(level);
  }
}
