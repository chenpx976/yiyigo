import { metrics } from "./engine-metrics";
import type { Advice, Level } from "./kata";
import type { Profile } from "./preferences";

const name = (level: Level) =>
  level === "local"
    ? "本地规则"
    : level === "rave"
      ? "RAVE"
      : "KataGo " + level;

type Result = {
  label: string;
  state: string;
  detail: string;
  tone: string;
  requested?: Level;
  stats?: ReturnType<typeof metrics>;
};

export function engineResult(requested: Level, data: Advice): Result {
  const local = data.engine === "local" || data.engine === "rave";
  const downgraded = data.engine !== requested || data.backend === "WASM";
  const backend = local ? "本机" : (data.backend ?? "后端未知");
  const reason = [
    data.temporary
      ? "本手暂用 b10，保留 b20 设置。"
      : data.engine !== requested
        ? name(requested) + " 未能完成本次计算。"
        : "",
    data.backend === "WASM"
      ? data.backendNote || "WebGPU 不可用，已改用 WASM。"
      : "",
    data.warning,
  ]
    .filter(Boolean)
    .join("\n");
  return {
    label: name(data.engine),
    state:
      (data.temporary && data.backend === "WebGPU"
        ? "暂用 · "
        : downgraded
          ? "降级 · "
          : "") + backend,
    tone: downgraded ? "fallback" : data.backend === "WebGPU" ? "gpu" : "local",
    detail: [
      "实际使用 " + name(data.engine) + " · " + backend,
      local
        ? "本机算法不使用 WebGPU。"
        : data.backend === "WebGPU"
          ? "本次推理已使用 WebGPU。"
          : data.backend === "WASM"
            ? "本次推理使用 WASM，未使用 WebGPU。"
            : "本次计算未返回后端信息。",
      reason,
    ]
      .filter(Boolean)
      .join("\n"),
  };
}

// Results belong to the real position, never to a download check or a trial board.
export class EngineStatus {
  private buttons =
    document.querySelectorAll<HTMLButtonElement>(".engine-badge");
  private details = document.getElementById("engine-detail")!;
  private profile!: Profile;
  private position?: object;
  private scope = "";
  private turn = 0;
  private last?: Result;
  private pending = false;
  private recorded = new WeakSet<Advice>();
  private logs = new Map<string, NonNullable<ReturnType<typeof metrics>>[]>();
  private renderMetrics(stats: ReturnType<typeof metrics>) {
    const block = document.getElementById("engine-metrics")!;
    block.hidden = !stats;
    document.getElementById("metric-note")!.textContent = stats?.search ?? "";
    if (stats) {
      block
        .querySelectorAll("b")
        .forEach((el, i) => (el.textContent = stats.values[i]));
      document.getElementById("metric-info")!.textContent = stats.info;
    }
    const log = document.getElementById("metric-log")!;
    const rows = this.logs.get(this.scope) ?? [];
    log.hidden = !rows.length;
    log.querySelector("div")!.replaceChildren(
      ...rows.map((row) => {
        const p = document.createElement("p");
        p.textContent =
          row.title +
          "\n" +
          row.values[0] +
          " · " +
          row.values[1] +
          " 次 · " +
          row.values[2] +
          " 次/秒";
        return p;
      }),
    );
  }

  sync(
    position: object,
    turn: number,
    profile: Profile,
    scope: string,
    reply?: Advice,
  ) {
    if (
      position !== this.position ||
      profile !== this.profile ||
      scope !== this.scope ||
      turn !== this.turn
    ) {
      this.last = undefined;
      this.pending = false;
    }
    this.position = position;
    this.profile = profile;
    this.scope = scope;
    this.turn = turn;
    if (reply) this.done(reply);
    else if (!this.pending) this.idle();
  }

  private show(result: Result) {
    this.renderMetrics(result.stats);
    document.getElementById("b20-transfer")!.style.display =
      this.profile.level === "b20" && this.scope === "小弈陪练" ? "" : "none";
    this.buttons.forEach((b) => {
      b.hidden = !this.scope;
      b.dataset.tone = result.tone;
      b.children[0].textContent = result.label;
      b.children[1].textContent = result.state;
      b.setAttribute(
        "aria-label",
        result.label + " · " + result.state + "，查看引擎详情",
      );
    });
    this.details.textContent = [
      this.scope + " · 第 " + this.turn + " 手",
      "设置为 " + name(result.requested ?? this.profile.level),
      result.detail,
    ].join("\n");
  }

  private idle() {
    this.show(
      this.last ?? {
        label: name(this.profile.level),
        state: "待计算",
        tone: "idle",
        detail:
          this.scope === "名局回响"
            ? "本手尚无计算结果。打开小弈，逐手讲解时会自动分析。"
            : "本局面尚无计算结果。等小弈应棋或请求分析后，这里会显示实际引擎。",
      },
    );
  }

  start(profile = this.profile, role = "") {
    this.pending = true;
    this.show({
      requested: profile.level,
      label: name(profile.level),
      state: "计算中",
      tone: "pending",
      detail: role + " 正在准备引擎或计算，尚未确认本次使用的后端。",
    });
  }

  cancel() {
    if (!this.pending) return;
    this.pending = false;
    this.idle();
  }

  done(data: Advice, profile = this.profile, role = "陪练", cached = false) {
    this.pending = false;
    const stats = metrics(data, this.turn);
    if (stats && !this.recorded.has(data)) {
      this.recorded.add(data);
      this.logs.set(
        this.scope,
        [stats, ...(this.logs.get(this.scope) ?? [])].slice(0, 12),
      );
    }
    const result = engineResult(profile.level, data);
    if (stats) stats.title += " · " + role;
    this.last = {
      ...result,
      requested: profile.level,
      detail: role + (cached ? " · 复用本局面结果" : "") + "\n" + result.detail,
      stats,
    };
    this.show(this.last);
  }

  fail(reason: string, label: string) {
    this.pending = false;
    this.show(
      (this.last = {
        label,
        state: "AI 未生效",
        tone: "fallback",
        detail: reason,
      }),
    );
  }
}

export const engineStatus = new EngineStatus();
