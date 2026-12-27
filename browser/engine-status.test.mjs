import { test } from "node:test";
import assert from "node:assert/strict";
import { chromium, webkit } from "playwright";
import { preview } from "vite";
import { startBot, choose } from "./menu.mjs";

async function setup(t, fallback = false) {
  const server = await preview({
    base: "/yi/",
    preview: { host: "127.0.0.1", port: 0 },
  });
  t.after(() => server.close());
  const browser = await (
    process.env.TEST_WEBKIT && !fallback ? webkit : chromium
  ).launch(
    fallback
      ? {
          args: [
            "--disable-webgpu",
            "--disable-gpu",
            "--enable-unsafe-swiftshader",
          ],
        }
      : {},
  );
  t.after(() => browser.close());
  const p = await browser.newPage({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
    serviceWorkers: "block",
  });
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  t.after(() => assert.deepEqual(errors, []));
  await p.goto("http://127.0.0.1:" + server.httpServer.address().port + "/yi/");
  await p.waitForSelector("#board[data-renderer]");
  return p;
}
const badge = ".arena-head .engine-badge";
test(
  "mobile engine status follows play, undo, review and continuous narration",
  { timeout: 95000 },
  async (t) => {
    const p = await setup(t);
    await startBot(p, "b15");
    assert.match(await p.innerText(badge), /待计算/);
    await p.locator(".intersection").nth(40).tap();
    await p.waitForSelector('#board[data-stone-count="2"]');
    console.log(await p.innerText(badge));
    assert.match(await p.innerText(badge), /KataGo b15.*(WebGPU|WASM)/s);
    await p.waitForTimeout(500);
    await p.screenshot({ path: "artifacts/engine-play.png" });
    await p.tap(badge);
    await p.waitForSelector("#engine-popover:visible");
    assert.match(await p.innerText("#engine-detail"), /实际使用 KataGo b15/);
    await p.tap("#engine-popover button");
    await p.tap("#coach-close");
    assert.ok(await p.isVisible(badge));
    await p.tap("#undo");
    assert.match(await p.innerText(badge), /待计算/);
    await p.tap("#review-tab");
    await p.waitForSelector("#next:enabled");
    await p.tap("#next");
    if (!(await p.isVisible("#coach"))) await p.tap("#ask-coach");
    await p.waitForSelector(badge + " span:text('KataGo b10')");
    await p.waitForSelector(badge + ' :text-matches("WebGPU|WASM")');
    await p.screenshot({ path: "artifacts/engine-review.png" });
    await choose(p, "playback-mode", "lesson");
    await p.tap("#auto");
    await p.waitForSelector("#coach[data-playing]");
    await p.waitForSelector(
      '.engine-badge:visible :text-matches("WebGPU|WASM")',
    );
    await p.screenshot({ path: "artifacts/engine-listen.png" });
  },
);
test(
  "b15 download failure and unavailable GPU report the actual fallback",
  { timeout: 75000 },
  async (t) => {
    const p = await setup(t, true);
    await p.route("**/g170-b15-v2.onnx", (r) =>
      r.fulfill({ status: 503, body: "" }),
    );
    await startBot(p, "b15");
    await p.locator(".intersection").nth(40).tap();
    await p.waitForSelector('#board[data-stone-count="2"]');
    console.log(await p.innerText(badge));
    assert.match(await p.innerText(badge), /b10.*降级.*WASM/s);
    await p.setViewportSize({ width: 320, height: 568 });
    await p.screenshot({ path: "artifacts/engine-fallback.png" });
    await p.tap(badge);
    assert.match(
      await p.innerText("#engine-detail"),
      /b15.*b10.*未使用 WebGPU.*503/s,
    );
    await p.waitForTimeout(400);
    await p.screenshot({ path: "artifacts/engine-detail.png" });
    await p.tap("#engine-popover button");
    await p.tap("#undo");
    await p.route("**/*.onnx", (r) => r.abort());
    await p.reload(); // Drop the already initialized b10 session.
    await startBot(p, "b20");
    await p.locator(".intersection").nth(40).tap();
    await p.waitForSelector('#board[data-stone-count="2"]');
    assert.match(await p.innerText(badge), /RAVE.*降级.*本机/s);
    await p.tap(badge);
    assert.match(await p.innerText("#engine-detail"), /本机算法不使用 WebGPU/);
  },
);

test(
  "per-move measurements and independent coaching checkboxes",
  { timeout: 100000 },
  async (t) => {
    const p = await setup(t);
    await startBot(p, "b15");
    await p.locator(".intersection").nth(40).tap();
    await p.waitForSelector('#board[data-stone-count="2"]');
    const toggle = (key) => p.tap("#quick-features [data-feature=" + key + "]");
    await p.tap(badge);
    await p.waitForSelector("#engine-metrics:visible");
    const stats = await p.locator(".metric-values b").allTextContents();
    console.log(stats, await p.innerText("#metric-info"));
    assert.ok(
      parseFloat(stats[0]) > 0 && Number(stats[1]) > 0 && Number(stats[2]) > 0,
    );
    await p.waitForTimeout(500);
    await p.screenshot({ path: "artifacts/engine-metrics.png" });
    assert.match(await p.innerText("#coach-note"), /胜率约/);
    await toggle("win");
    assert.doesNotMatch(await p.innerText("#coach-note"), /胜率约/);
    await toggle("territory");
    assert.equal(await p.isVisible("#territory-open"), false);
    assert.equal(await p.locator(".territory-dot").count(), 0);
    await toggle("hints");
    assert.doesNotMatch(await p.innerText("#coach-actions"), /看演示|给点提示/);
    await toggle("win");
    assert.match(await p.innerText("#coach-note"), /胜率约/);
    assert.equal(await p.locator("#metric-log p").count(), 1);
    await p.tap("#engine-popover button");
    await p.locator(".intersection").nth(0).tap();
    await p.waitForSelector('#board[data-stone-count="4"]');
    await p.tap(badge);
    assert.equal(await p.locator("#metric-log p").count(), 2);
    assert.match(await p.innerText("#metric-info"), /复用模型/);
    await p.tap("#metric-log summary");
    await p.screenshot({ path: "artifacts/engine-log.png" });
    await p.tap("#engine-popover button");
    await p.tap("#review-tab");
    await p.waitForSelector("#next:enabled");
    await p.tap("#next");
    if (!(await p.isVisible("#coach"))) await p.tap("#ask-coach");
    await p.waitForSelector(badge + ' :text-matches("WebGPU|WASM")');
    await p.tap(badge);
    assert.equal(await p.locator("#quick-features input:checked").count(), 3);
    assert.equal(await p.locator("#metric-log p").count(), 1);
    await toggle("hints");
    assert.doesNotMatch(await p.innerText("#coach-note"), /小弈建议|推荐分/);
    assert.match(await p.innerText("#coach-note"), /胜率约/);
    await toggle("territory");
    await toggle("win");
    assert.doesNotMatch(
      await p.innerText("#coach-note"),
      /小弈建议|推荐分|胜率约|绿圈/,
    );
    await toggle("hints");
    assert.match(await p.innerText("#coach-note"), /小弈建议/);
    assert.equal(await p.locator("#metric-log p").count(), 1);
    await p.tap("#engine-popover button");
    await p.tap("[data-dialog=settings-dialog]");
    await p.check("[name=review-depth][value=quick]");
    for (const model of ["b15", "b20"]) {
      await p.check("[name=review-level][value=" + model + "]");
      await p.waitForSelector(badge + " span:text('KataGo " + model + "')");
      await p.waitForSelector(badge + ' :text-matches("WebGPU|WASM")');
    }
    await p.tap("#settings-dialog [data-close]");
    await p.tap(badge);
    const entries = await p.locator("#metric-log p").allTextContents();
    console.log(entries);
    assert.match(entries[0], /1 手 · b20/);
    assert.match(entries[1], /1 手 · b15/);
    await p.waitForTimeout(450);
    await p.screenshot({ path: "artifacts/engine-comparison.png" });
    await p.tap("#engine-popover button");
    await p.reload();
    await p.waitForSelector("#board[data-renderer]");
    await p.tap("[data-dialog=settings-dialog]");
    await p.tap("[data-section=play]");
    assert.equal(await p.locator("#setting-features input:checked").count(), 1);
    assert.ok(await p.isChecked("#setting-features [data-feature=win]"));
    await p.tap("[data-section=review]");
    assert.ok(await p.isChecked("#setting-features [data-feature=hints]"));
    assert.equal(
      await p.isChecked("#setting-features [data-feature=win]"),
      false,
    );
  },
);

test(
  "inline teaching controls follow the real move and each mode",
  { timeout: 75000 },
  async (t) => {
    const p = await setup(t);
    const control = (k) =>
      p.locator("#board-features [data-feature=" + k + "]");
    const tap = (k) => control(k).locator("..").tap();
    await startBot(p, "b15");
    assert.equal(await p.isVisible("#win-meter"), false);
    await p.locator(".intersection").nth(40).tap();
    await p.waitForSelector("#win-meter:visible");
    await p.waitForTimeout(500);
    const verifySide = async (side) => {
      const rate = await p.innerText(
        "#win-meter span:" + (side === "黑" ? "first" : "last") + "-child",
      );
      assert.ok(
        (await p.innerText("#coach-note")).includes(
          rate.replace(" ", "棋胜率约 "),
        ),
      );
    };
    await verifySide("黑");
    await p.screenshot({ path: "artifacts/assists-play.png" });
    await tap("territory");
    assert.equal(await p.locator(".territory-dot").count(), 0);
    assert.equal(await p.isVisible("#territory-open"), false);
    await tap("win");
    assert.equal(await p.isVisible("#win-meter"), false);
    await tap("hints");
    assert.doesNotMatch(await p.innerText("#coach-actions"), /给点提示/);
    await p.tap(badge);
    assert.equal(await p.locator("#quick-features input:checked").count(), 0);
    assert.equal(await p.locator("#metric-log p").count(), 1);
    await p.tap("#quick-features [data-feature=win]");
    await p.tap("#engine-popover button");
    assert.ok(await control("win").isChecked());
    await verifySide("黑");
    await p.tap("#review-tab");
    await p.waitForSelector("#next:enabled");
    await p.tap("#next");
    if (!(await p.isVisible("#coach"))) await p.tap("#ask-coach");
    await p.waitForSelector("#win-meter:visible");
    assert.equal(await p.locator("#board-features input:checked").count(), 3);
    await verifySide("白");
    await p.waitForTimeout(400);
    await p.screenshot({ path: "artifacts/assists-review.png" });
    await tap("hints");
    assert.doesNotMatch(await p.innerText("#coach-note"), /小弈建议|推荐分/);
    await choose(p, "playback-mode", "lesson");
    await p.tap("#auto");
    await p.waitForSelector("#coach[data-playing]");
    await tap("territory");
    assert.equal(await p.getAttribute("#auto", "aria-pressed"), "true");
    assert.equal(await p.locator("#metric-log p").count(), 1);
    await p.tap("#auto");
    await p.tap("#play-tab");
    if (!(await p.isVisible("#coach"))) await p.tap("#ask-coach");
    assert.equal(await p.locator("#board-features input:checked").count(), 1);
    await p.tap("#undo");
    assert.equal(await p.isVisible("#win-meter"), false);
  },
);

test(
  "automatic scored points are independent and follow live turns",
  { timeout: 90000 },
  async (t) => {
    const p = await setup(t);
    const toggle = (key) =>
      p.tap("#board-features label:has([data-feature=" + key + "])");
    const marks = p.locator("#board .candidate:visible");
    const scores = async () => {
      await marks.first().waitFor({ timeout: 20000 });
      const entries = await marks.evaluateAll((es) =>
        es.map((e) => [
          e.dataset.key,
          Number(e.dataset.score),
          e.parentElement.getAttribute("aria-label"),
        ]),
      );
      console.log(entries);
      assert.ok(entries.length >= 1 && entries.length <= 3);
      assert.equal(Math.max(...entries.map((e) => e[1])), 100);
      for (const [key, score, label] of entries) {
        assert.ok(score > 0 && score <= 100);
        assert.equal(label, key + " 空点");
      }
      return entries;
    };
    await startBot(p, "b15");
    assert.equal(await marks.count(), 0);
    await toggle("points");
    await scores();
    const first = p.locator('.intersection:has(.candidate[data-rank="0"])');
    await first.tap();
    await p.waitForSelector('#board[data-stone-count="2"]');
    const after = await scores();
    const measured = await p.locator("#metric-log p").count();
    await toggle("hints");
    assert.deepEqual(await scores(), after);
    await p.waitForTimeout(400);
    await p.screenshot({ path: "artifacts/points-play.png" });
    await toggle("points");
    assert.equal(await p.locator("#board .candidate").count(), 0);
    await toggle("points");
    assert.deepEqual(await scores(), after);
    assert.equal(await p.locator("#metric-log p").count(), measured);
    await first.tap();
    await p.waitForSelector('#board[data-stone-count="4"]');
    await scores();
    await p.tap("#undo");
    assert.deepEqual(await scores(), after);
    await p.tap("#review-tab");
    await p.waitForSelector("#next:enabled");
    await p.tap("#next");
    if (!(await p.isVisible("#coach"))) await p.tap("#ask-coach");
    await p.waitForSelector("#win-meter:visible");
    assert.equal(await marks.count(), 0);
    await toggle("points");
    await scores();
    await toggle("hints");
    await p.tap("#next");
    await p.waitForSelector("#win-meter:visible");
    await scores();
    assert.equal(await p.inputValue("#timeline"), "2");
    await p.waitForTimeout(500);
    await p.screenshot({ path: "artifacts/points-review.png" });
    await p.setViewportSize({ width: 320, height: 568 });
    await p.waitForTimeout(250);
    assert.ok(
      await p.evaluate(
        () =>
          document.documentElement.scrollWidth <= innerWidth &&
          document.documentElement.scrollHeight <= innerHeight,
      ),
    );
    await p.screenshot({ path: "artifacts/points-small.png" });
    await p.tap("#play-tab");
    await scores();
    await p.reload();
    await p.waitForSelector("#board[data-renderer]");
    await scores();
  },
);
