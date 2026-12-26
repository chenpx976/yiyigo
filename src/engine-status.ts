import type { Advice, Level } from "./kata";
import type { Profile } from "./preferences";

const name = (level: Level) =>
  level === "local"
    ? "本地规则"
    : level === "rave"
      ? "RAVE"
      : "KataGo " + level;

type Result = { label: string; state: string; detail: string; tone: string };

export function engineResult(requested: Level, data: Advice): Result {
  const local = data.engine === "local" || data.engine === "rave";
  const downgraded = data.engine !== requested || data.backend === "WASM";
  const backend = local ? "本机" : (data.backend ?? "后端未知");
  const reason = [
    data.engine !== requested ? name(requested) + " 未能完成本次计算。" : "",
    data.backend === "WASM"
      ? data.backendNote || "WebGPU 不可用，已改用 WASM。"
      : "",
    data.warning,
  ]
    .filter(Boolean)
    .join("\n");
  return {
    label: name(data.engine),
    state: (downgraded ? "降级 · " : "") + backend,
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
      "设置为 " + name(this.profile.level),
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

  start() {
    this.pending = true;
    this.show({
      label: name(this.profile.level),
      state: "计算中",
      tone: "pending",
      detail: "正在准备引擎或计算，尚未确认本次使用的后端。",
    });
  }

  cancel() {
    if (!this.pending) return;
    this.pending = false;
    this.idle();
  }

  done(data: Advice) {
    this.pending = false;
    this.show((this.last = engineResult(this.profile.level, data)));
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
