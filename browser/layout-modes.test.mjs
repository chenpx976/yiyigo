import { test } from "node:test";
import assert from "node:assert/strict";
import { webkit, chromium } from "playwright";
import { preview } from "vite";
import { startBot } from "./menu.mjs";

test("layout follows available room and remembers manual overrides without restarting play", async () => {
  const s = await preview({
    base: "/yi/",
    preview: { host: "127.0.0.1", port: 0 },
  });
  const b = await (process.env.TEST_WEBKIT ? webkit : chromium).launch();
  try {
    const p = await b.newPage({
      viewport: { width: 390, height: 844 },
      isMobile: true,
      hasTouch: true,
    });
    p.setDefaultTimeout(10000);
    await p.goto("http://127.0.0.1:" + s.httpServer.address().port + "/yi/");
    await p.waitForSelector("#board[data-renderer]");
    async function select(mode) {
      await p.tap("[data-dialog=settings-dialog]");
      await p.tap("[data-section=general]");
      await p.check("[name=layout][value=" + mode + "]");
      await p.tap("#settings-dialog [data-close]");
    }
    async function setRange(scope, value) {
      await p.tap("[data-dialog=settings-dialog]");
      await p.tap("[data-section=" + scope + "]");
      await p.check("[name=lesson-range][value=" + value + "]");
      await p.tap("#settings-dialog [data-close]");
    }
    async function assertPair() {
      await p.waitForFunction(() =>
        document.querySelector("#coach-note").textContent.includes("第 4 手"),
      );
      assert.deepEqual(
        (await p.textContent("#coach-note")).match(/第 \d+ 手/g),
        ["第 3 手", "第 4 手"],
      );
      assert.equal(await p.locator("#recent-moves span").count(), 2);
    }
    const results = [];
    async function check(width, height, mode, name) {
      await p.setViewportSize({ width, height });
      await p.waitForSelector("html[data-layout=" + mode + "]");
      await p.waitForTimeout(480);
      if (name)
        await p.screenshot({
          path: "artifacts/layout-" + name + ".png",
          fullPage: true,
        });
      const metrics = await p.evaluate(() => {
        const rect = (id) => document.querySelector(id).getBoundingClientRect();
        return {
          w: document.documentElement.scrollWidth,
          h: document.documentElement.scrollHeight,
          board: rect("#board").width,
          bottom: rect(".control-dock").bottom,
          clip:
            document.querySelector("#coach").scrollHeight -
            document.querySelector("#coach").clientHeight,
          note: rect("#coach-copy").height,
        };
      });
      console.log(width, height, mode, name, JSON.stringify(metrics));
      results.push({ width, height, metrics });
      assert.equal(await p.isVisible("#recent-moves"), mode === "full");
    }
    await startBot(p, "b15");
    await p.locator(".intersection").nth(40).tap();
    await p.waitForSelector('#board[data-stone-count="2"]');
    await p.waitForSelector("#win-meter:visible");
    await check(390, 844, "minimal", "phone");
    await check(1180, 820, "full", "wide");
    assert.equal(await p.locator("#recent-moves span").count(), 2);
    await check(820, 1180, "full", "portrait");
    await check(768, 1024, "full");
    await check(1024, 1366, "full");
    await check(1366, 1024, "full");
    await check(1180, 720, "full");
    await check(820, 1080, "full");
    await select("minimal");
    await check(1180, 820, "minimal", "simple");
    await p.waitForSelector('#board[data-stone-count="2"]');
    await select("full");
    await check(390, 844, "full", "phone-full");
    await check(375, 667, "full");
    await check(844, 390, "full");
    await p.setViewportSize({ width: 1180, height: 820 });
    await p.locator(".intersection").nth(0).tap();
    await p.waitForSelector('#board[data-stone-count="4"]');
    await setRange("play", "pair");
    await assertPair();
    await p.reload();
    await p.waitForSelector("html[data-layout=full]");
    await select("auto");
    await p.tap("#review-tab");
    await p.waitForSelector("#next:enabled");
    await p.tap("#next");
    if (!(await p.isVisible("#coach"))) await p.tap("#ask-coach");
    await check(820, 1180, "full", "record");
    await check(1180, 820, "full", "wide-review");
    await check(1024, 768, "full", "small-tablet");
    await check(390, 844, "minimal");
    await p.setViewportSize({ width: 1180, height: 820 });
    for (let i = 0; i < 3; i++) await p.tap("#next");
    assert.equal(await p.locator("#recent-moves span").count(), 4);
    await setRange("review", "pair");
    await p.waitForSelector("#win-meter:visible");
    await assertPair();
    await check(1180, 820, "full", "pair");
    await setRange("review", "context");
    assert.equal(await p.locator("#recent-moves span").count(), 4);
    await p.tap("[data-dialog=settings-dialog]");
    await p.tap("[data-section=play]");
    assert.ok(await p.isChecked("[name=lesson-range][value=pair]"));
    for (const { width, height, metrics: m } of results) {
      assert.ok(
        m.h <= height + 1 &&
          m.clip <= 1 &&
          m.w <= width + 1 &&
          m.bottom <= height + 1 &&
          m.board > 250 &&
          m.note > 35,
        JSON.stringify({ width, height, m }),
      );
    }
  } finally {
    await b.close();
    await s.close();
  }
});
