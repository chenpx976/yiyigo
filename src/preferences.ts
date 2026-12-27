import type { Depth, Level } from "./kata";
import "./preferences.css";
import { presets, same, type Role, type Plan } from "./ai-plan";

export type Profile = { level: Level; depth: Depth };
export type Scope = "play" | "review";
const switches = {
  hints: "落子提示",
  points: "推荐点",
  territory: "地盘预测",
  win: "胜率目差",
};
export type Features = Record<keyof typeof switches, boolean>;
function readFeatures(scope: Scope): Features {
  const defaults = { hints: true, points: false, territory: true, win: true };
  try {
    const stored = JSON.parse(
      localStorage.getItem("yiyigo-features-" + scope) ?? "{}",
    );
    for (const key of Object.keys(defaults) as (keyof Features)[])
      if (typeof stored?.[key] === "boolean") defaults[key] = stored[key];
  } catch {
    /* Storage is optional. */
  }
  return defaults;
}
export type Opponent = "human" | "bot";

const levels = {
  local: ["启蒙", "本机规则，练习吃子"],
  rave: ["新手", "RAVE · 离线模拟"],
  b6: ["轻练", "KataGo b6 · 响应快"],
  b10: ["进阶", "KataGo b10 · 均衡"],
  b15: ["挑战", "KataGo b15 · 较耗电"],
  b20: ["深研", "KataGo b20 · 高性能"],
} satisfies Record<Level, string[]>;
const depths = {
  quick: "快速",
  standard: "标准",
  deep: "深入",
} satisfies Record<Depth, string>;
const defaults: Record<Scope, Profile> = {
  play: { level: "b6", depth: "quick" },
  review: { level: "b10", depth: "standard" },
};

export function loadProfile(scope: Scope): Profile {
  const fallback = defaults[scope];
  try {
    const raw = localStorage.getItem("yiyigo-ai-" + scope);
    const saved = raw
      ? JSON.parse(raw)
      : { level: localStorage.getItem("yiyigo-level"), depth: "standard" };
    if (
      typeof saved?.level === "string" &&
      Object.hasOwn(levels, saved.level) &&
      typeof saved.depth === "string" &&
      Object.hasOwn(depths, saved.depth)
    )
      return { level: saved.level, depth: saved.depth };
  } catch {
    /* Private browsing or a malformed preference. */
  }
  return { ...fallback };
}

const el = (id: string) => document.getElementById(id)!;
const checked = (root: HTMLElement, name: string) =>
  root.querySelector<HTMLInputElement>('input[name="' + name + '"]:checked')!
    .value;

function profileOptions(
  root: HTMLElement,
  profile: Profile,
  prefix: string,
  title = "陪练棋力",
) {
  root.innerHTML = `<fieldset class="radio-grid two"><legend>${title}</legend>
    ${Object.entries(levels)
      .map(
        ([value, [title, detail]]) =>
          `<label><input type="radio" name="${prefix}-level" value="${value}" ${value === profile.level ? "checked" : ""}><strong>${title}</strong><small>${detail}</small></label>`,
      )
      .join("")}
    </fieldset>
    <fieldset class="radio-grid depth" ${profile.level === "local" ? "hidden" : ""}><legend>思考深度</legend>
    ${Object.entries(depths)
      .map(
        ([value, title]) =>
          `<label><input type="radio" name="${prefix}-depth" value="${value}" ${value === profile.depth ? "checked" : ""}>${title}</label>`,
      )
      .join("")}
    </fieldset>`;
}

function readProfile(root: HTMLElement, prefix: string): Profile {
  const level = checked(root, prefix + "-level") as Level;
  root.querySelector<HTMLElement>(".depth")!.hidden = level === "local";
  return { level, depth: checked(root, prefix + "-depth") as Depth };
}

export function setupPreferences(ctx: {
  current: () => { n: number; opponent: Opponent; scope: Scope };
  start: (size: number, opponent: Opponent) => Promise<boolean>;
  changed: (scope: Scope, opponent?: boolean) => void;
  rangeChanged: () => void;
  refreshFeatures: (key: keyof Features) => void;
  download: (model: Level) => void;
}) {
  const profiles = { play: loadProfile("play"), review: loadProfile("review") };
  function loadPlan(scope: Scope): Plan {
    const base = scope === "play" ? presets.smooth : presets.balanced;
    const plan: Plan = {
      ...base,
      lesson: scope === "review" ? profiles.review : base.lesson,
    };
    try {
      const saved = JSON.parse(
        localStorage.getItem("yiyigo-plan-" + scope) ?? "{}",
      );
      for (const key of Object.keys(plan) as Role[]) {
        const p = saved?.[key];
        if (
          p &&
          typeof p.level === "string" &&
          Object.hasOwn(levels, p.level) &&
          typeof p.depth === "string" &&
          Object.hasOwn(depths, p.depth)
        )
          plan[key] = p;
      }
    } catch {}
    return plan;
  }
  const plans = { play: loadPlan("play"), review: loadPlan("review") };
  const editing = { play: false, review: false };
  const roles = {
    bot: "陪练",
    points: "推荐点",
    lesson: "讲解",
    deep: "深入分析",
  };
  let role: keyof typeof roles = "bot";
  function savePlan() {
    if (scope === "review") save(scope, plans.review.lesson);
    try {
      localStorage.setItem(
        "yiyigo-plan-" + scope,
        JSON.stringify(plans[scope]),
      );
    } catch {
      el("pref-warning").hidden = false;
    }
  }
  function renderPlan() {
    const plan = plans[scope];
    const current = editing[scope]
      ? "custom"
      : (Object.entries(presets).find(([, p]) =>
          (Object.keys(plan) as Role[]).every((k) => same(plan[k], p[k])),
        )?.[0] ?? "custom");
    const options = (
      name: string,
      items: Record<string, string>,
      selected: string,
    ) =>
      Object.entries(items)
        .map(
          ([key, label]) =>
            `<label><input type="radio" name="${name}" value="${key}" ${selected === key ? "checked" : ""}>${label}</label>`,
        )
        .join("");
    el("ai-plan").innerHTML =
      `<fieldset class="radio-grid depth"><legend>学习方案 · 不改变陪练棋力</legend>${options("preset", { smooth: "流畅", balanced: "均衡", pro: "专业", custom: "自定义" }, current)}</fieldset>
    <p>${({ smooth: "快速响应，适合长时间练习。", balanced: "兼顾速度与分析深度。", pro: "深入分析使用 b20，等待更久、耗电更多。", custom: "选择下方用途，分别调整模型和思考深度。" } as Record<string, string>)[current]}</p>
    <fieldset class="radio-grid depth"><legend>按用途调整</legend>${options("role", scope === "play" ? roles : { points: roles.points, lesson: roles.lesson, deep: roles.deep }, role)}</fieldset>`;
    const profile = role === "bot" ? profiles.play : plan[role];
    el("role-summary").textContent = (Object.keys(plan) as Role[])
      .map(
        (k) =>
          roles[k] +
          " " +
          (plan[k].level.startsWith("b")
            ? plan[k].level
            : levels[plan[k].level][0]),
      )
      .join("  ·  ");
    profileOptions(settings, profile, scope, roles[role] + "引擎");
    ctx.download(profile.level);
  }
  el("ai-plan").onchange = (e) => {
    const input = e.target as HTMLInputElement;
    if (input.name === "role") role = input.value as typeof role;
    else {
      editing[scope] = input.value === "custom";
      if (input.value !== "custom") {
        plans[scope] = { ...presets[input.value as keyof typeof presets] };
        savePlan();
        ctx.changed(scope);
      }
      role = "lesson";
    }
    renderPlan();
  };
  const features = {
    play: readFeatures("play"),
    review: readFeatures("review"),
  };
  function featureOptions(id: string, scope: Scope) {
    const box = el(id);
    box.replaceChildren();
    box.dataset.scope = scope;
    for (const key of Object.keys(switches) as (keyof Features)[]) {
      const label = document.createElement("label");
      const input = document.createElement("input");
      input.type = "checkbox";
      input.checked = features[scope][key];
      input.dataset.feature = key;
      input.setAttribute("aria-label", switches[key]);
      input.onchange = () => {
        features[scope][key] = input.checked;
        try {
          localStorage.setItem(
            "yiyigo-features-" + scope,
            JSON.stringify(features[scope]),
          );
        } catch {
          el("pref-warning").hidden = false;
        }
        for (const peer of document.querySelectorAll<HTMLInputElement>(
          `[data-scope="${scope}"] input[data-feature="${key}"]`,
        ))
          peer.checked = input.checked;
        if (scope === ctx.current().scope) ctx.refreshFeatures(key);
      };
      const compact = {
        hints: "提示",
        points: "推荐点",
        territory: "地盘",
        win: "胜率",
      };
      label.append(
        input,
        id === "board-features" ? compact[key] : switches[key],
      );
      if (id === "live-features") {
        const help = document.createElement("small");
        help.textContent = {
          hints: "小弈讲解对方的意图，并给出应对思路。",
          points: "深绿色是首选，数字是推荐分，满分 100。",
          territory: "点「地盘对比」看双方可能围住的区域。",
          win: "黑白条表示胜率。胜率和地盘需要 KataGo。",
        }[key];
        label.append(help);
      }
      box.append(label);
    }
  }
  const updateBoardFeatures = () =>
    featureOptions("board-features", ctx.current().scope);
  updateBoardFeatures();
  document.addEventListener("modechange", updateBoardFeatures);
  el("engine-popover").addEventListener("beforetoggle", (e) => {
    if ((e as ToggleEvent).newState === "open") {
      featureOptions("quick-features", ctx.current().scope);
      el("engine-popover").scrollTop = 0;
    }
  });
  const form = el("new-form") as HTMLFormElement;
  const draft = el("new-profile");
  const settings = el("profile-options");
  let scope: Scope = "play";
  function readRange(key: Scope) {
    try {
      return localStorage.getItem("yiyigo-pair-" + key) === "true";
    } catch {
      return false;
    }
  }
  const pairOnly = { play: readRange("play"), review: readRange("review") };
  const ranges = el("lesson-range").querySelectorAll("input");
  for (const input of ranges)
    input.onchange = () => {
      pairOnly[scope] = input.value === "pair";
      try {
        localStorage.setItem("yiyigo-pair-" + scope, String(pairOnly[scope]));
      } catch {
        /* Keep the session preference. */
      }
      if (scope === ctx.current().scope) ctx.rangeChanged();
    };

  function save(key: Scope, profile: Profile) {
    profiles[key] = profile;
    try {
      localStorage.setItem("yiyigo-ai-" + key, JSON.stringify(profile));
    } catch {
      el("pref-warning").hidden = false;
    }
  }
  function summarize() {
    draft.hidden = checked(form, "opponent") === "human";
    const profile = readProfile(draft, "new");
    el("new-summary").textContent =
      checked(form, "size") +
      " 路 · " +
      (draft.hidden
        ? "同屏双人"
        : "你执黑 · " +
          levels[profile.level][0] +
          (profile.level === "local" ? "" : " · " + depths[profile.depth]));
  }
  form.onchange = summarize;
  form.onsubmit = async (e) => {
    e.preventDefault();
    const opponent = checked(form, "opponent") as Opponent;
    const profile = readProfile(draft, "new");
    if (!(await ctx.start(Number(checked(form, "size")), opponent))) return;
    if (opponent === "bot") {
      save("play", profile);
      ctx.changed("play", true);
    }
    (el("new-dialog") as HTMLDialogElement).close();
  };

  function section(key: Scope | "general") {
    for (const b of document.querySelectorAll<HTMLElement>(
      "#settings-tabs button",
    ))
      b.setAttribute("aria-pressed", String(b.dataset.section === key));
    el("general-settings").hidden = key !== "general";
    el("ai-settings").hidden = key === "general";
    if (key === "general") return;
    scope = key;
    el("placement").hidden = key !== "play";
    for (const input of ranges)
      input.checked = input.value === (pairOnly[scope] ? "pair" : "context");
    featureOptions("setting-features", scope);
    el("scope-help").textContent =
      key === "play"
        ? "陪练决定对手强度。学习方案只调整小弈的辅助功能。"
        : "只用于名局和导入棋谱的分析。深入思考需要更长时间。";
    role = scope === "play" ? "bot" : "lesson";
    renderPlan();
  }
  for (const b of document.querySelectorAll<HTMLButtonElement>(
    "#settings-tabs button",
  ))
    b.onclick = () => section(b.dataset.section as Scope | "general");
  settings.onchange = () => {
    const profile = readProfile(settings, scope);
    if (role === "bot") save("play", profile);
    else {
      editing[scope] = false;
      plans[scope][role] = profile;
      savePlan();
    }
    renderPlan();
    ctx.changed(scope, role === "bot");
  };

  const mirrors = document.querySelectorAll<HTMLInputElement>(
    "#assist-dialog [data-mirror]",
  );
  for (const input of mirrors)
    input.onchange = () => {
      const original = el(input.dataset.mirror!) as HTMLInputElement;
      original.checked = input.checked;
      original.dispatchEvent(new Event("change", { bubbles: true }));
    };
  function prepare(dialog: string) {
    const current = ctx.current();
    if (dialog === "assist-dialog") {
      el("play-assists").hidden = current.scope !== "play";
      el("assist-scope").textContent =
        current.scope === "play" ? "对局辅助" : "棋谱辅助";
      featureOptions("live-features", current.scope);
      for (const input of mirrors)
        input.checked = (el(input.dataset.mirror!) as HTMLInputElement).checked;
    } else if (dialog === "new-dialog") {
      form.querySelector<HTMLInputElement>(
        `[name=size][value="${current.n}"]`,
      )!.checked = true;
      form.querySelector<HTMLInputElement>(
        `[name=opponent][value="${current.opponent}"]`,
      )!.checked = true;
      profileOptions(draft, profiles.play, "new");
      summarize();
    } else if (dialog === "settings-dialog") {
      section(
        (el("engine-options") as HTMLFieldSetElement).disabled
          ? scope
          : current.scope,
      );
    }
    el(dialog).scrollTop = 0;
  }
  return { profiles, plans, features, pairOnly, prepare };
}
