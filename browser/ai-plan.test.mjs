import { test } from "node:test";
import assert from "node:assert/strict";
import { chromium, webkit } from "playwright";
import { preview } from "vite";
import { startBot, tapCheck } from "./menu.mjs";

async function setup(t) {
  const server = await preview({
    base: "/yi/",
    preview: { host: "127.0.0.1", port: 0 },
  });
  t.after(() => server.close());
  const browser = await (process.env.TEST_WEBKIT ? webkit : chromium).launch();
  t.after(() => browser.close());
  const p = await browser.newPage({
    isMobile: true,
    hasTouch: true,
    viewport: { width: 390, height: 844 },
    serviceWorkers: "block",
  });
  p.setDefaultTimeout(12000);
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  t.after(() => assert.deepEqual(errors, []));
  await p.addInitScript(() => {
    window.jobs = [];
    const post = Worker.prototype.postMessage;
    Worker.prototype.postMessage = function (msg, ...args) {
      if (msg.position && msg.level) {
        if (msg.guard && !window.simulate)
          this.addEventListener(
            "message",
            (e) => (window.checkedMove = e.data),
            { once: true },
          );
        window.jobs.push([msg.level, msg.depth, !!msg.bot, msg.played ?? null]);
        if (window.simulate && msg.played !== undefined) {
          if (window.simulate === "hold") return;
          const data =
            window.simulate === "error"
              ? { error: "offline" }
              : { engine: msg.level, move: 40, difference: 6 };
          setTimeout(
            () => this.dispatchEvent(new MessageEvent("message", { data })),
            60,
          );
          return;
        }
      }
      return post.call(this, msg, ...args);
    };
  });
  await p.goto("http://127.0.0.1:" + server.httpServer.address().port + "/yi/");
  await p.waitForSelector("#board[data-renderer]");
  return p;
}
test("independent roles, real inference, shared suggestions and no deep preload", async (t) => {
  const p = await setup(t);
  await p.tap("[data-dialog=settings-dialog]");
  await tapCheck(p, "[name=preset][value=balanced]");
  await tapCheck(p, "[name=role][value=deep]");
  assert.ok(await p.isChecked("[name=play-level][value=b15]"));
  await tapCheck(p, "[name=play-level][value=b20]");
  assert.ok(await p.isChecked("[name=preset][value=custom]"));
  await tapCheck(p, "[name=role][value=bot]");
  assert.ok(await p.isChecked("[name=play-level][value=b6]"));
  await tapCheck(p, "[name=play-level][value=local]");
  await tapCheck(p, "[name=role][value=lesson]");
  assert.ok(await p.isChecked("[name=play-level][value=b10]"));
  await p.locator("#settings-dialog").evaluate((el) => (el.scrollTop = 0));
  await p.waitForTimeout(350);
  await p.screenshot({ path: "artifacts/plan-phone.png" });
  await p.setViewportSize({ width: 820, height: 1180 });
  await p.waitForTimeout(350);
  await p.screenshot({ path: "artifacts/plan-tablet.png" });
  await p.tap("[data-section=review]");
  assert.ok(await p.isChecked("[name=preset][value=balanced]"));
  await p.tap("#settings-dialog [data-close]");
  await p.waitForURL((url) => !url.hash.endsWith("/settings"));
  await p.reload();
  await p.waitForSelector("#board[data-renderer]");
  await startBot(p, undefined, true);
  await p.locator(".intersection").nth(40).tap();
  await p.waitForSelector('#board[data-stone-count="2"]');
  await p.waitForSelector('#coach-engine:text("KataGo b10")');
  await tapCheck(p, "#board-features [data-feature=points]");
  await p.waitForSelector(".candidate");
  await p.tap("#coach-close");
  await p.tap("#ask-coach");
  await p.waitForTimeout(750);
  console.log(await p.innerText(".arena-head .engine-badge"));
  assert.deepEqual(await p.evaluate(() => window.jobs), [
    ["local", "quick", true, null],
    ["b10", "standard", false, null],
  ]);
  await p.tap("#assist-open");
  await tapCheck(p, "#guard-move");
  await tapCheck(p, "[name=guard][value=strict]");
  await tapCheck(p, "#try-first");
  await p.tap("#assist-dialog [data-close]");
  await p.waitForURL((url) => !url.hash.endsWith("/assist"));
  await p
    .locator(".intersection:has(.candidate[data-score='100'])")
    .first()
    .tap();
  await p.waitForFunction(() => window.checkedMove);
  const checked = await p.evaluate(() => window.checkedMove);
  assert.equal(checked.engine, "b10");
  assert.equal(checked.visits, undefined);
  assert.ok(Number.isFinite(checked.difference));
  await p.tap("#cancel-move");
  await p.waitForSelector(".candidate");
  assert.equal(await p.getAttribute("#board", "data-stone-count"), "2");
  if (
    (await p.isVisible("#coach-ask")) &&
    (await p.getAttribute("#coach-ask", "aria-expanded")) === "false"
  )
    await p.tap("#coach-ask");
  await p.fill("#coach-query", "下一手怎么下");
  await p.press("#coach-query", "Enter");
  await p.waitForSelector('#coach-engine:text("KataGo b10")');
  assert.equal(await p.evaluate(() => window.jobs.length), 3);
  assert.match(await p.textContent("#engine-detail"), /复用本局面结果/);
});
test("strict check, cancellation, explicit override and fallback never commit stale moves", async (t) => {
  const p = await setup(t);
  await p.tap("#assist-open");
  await tapCheck(p, "#guard-move");
  await tapCheck(p, "[name=guard][value=strict]");
  await p.waitForTimeout(300);
  await p.screenshot({ path: "artifacts/plan-guard.png" });
  await p.tap("#assist-dialog [data-close]");
  await p.waitForURL((url) => !url.hash.endsWith("/assist"));
  const play = (i) => p.locator(".intersection").nth(i).tap();
  const simulate = (mode) => p.evaluate((m) => (window.simulate = m), mode);
  await simulate("hold");
  await play(10);
  await play(10);
  await p.evaluate(() => {
    Object.defineProperty(document, "hidden", {
      configurable: true,
      value: true,
    });
    document.dispatchEvent(new Event("visibilitychange"));
    delete document.hidden;
    document.dispatchEvent(new Event("visibilitychange"));
  });
  assert.ok(await p.isHidden("#move-preview"));
  await simulate("loss");
  await play(20);
  await p.waitForSelector('#preview-warning:text("6 目")');
  assert.equal(await p.getAttribute("#board", "data-stone-count"), "0");
  await play(20);
  await p.waitForSelector('#board[data-stone-count="1"]');
  await simulate("error");
  await play(60);
  await p.waitForSelector('#preview-warning:text("基础检查")');
  assert.equal(await p.getAttribute("#board", "data-stone-count"), "1");
  await p.tap("#cancel-move");
  assert.deepEqual(
    await p.evaluate(() => window.jobs.map((j) => j[3])),
    [10, 20, 60],
  );
  await simulate(null);
  await play(40);
  await p.waitForFunction(
    () =>
      document.querySelector("#board").dataset.stoneCount === "2" ||
      document.querySelector("#preview-warning").textContent.includes("仍想下"),
  );
  console.log(
    "real strict check",
    await p.getAttribute("#board", "data-stone-count"),
    await p.innerText("#preview-warning"),
  );
});
