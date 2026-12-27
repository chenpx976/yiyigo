import { tapCheck } from "./menu.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { preview } from "vite";
import { webkit, chromium } from "playwright";
test("in-game switches, candidate marks, warning override and cancellation", async (t) => {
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
  });
  p.setDefaultTimeout(10000);
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  await p.goto("http://127.0.0.1:" + server.httpServer.address().port + "/yi/");
  await p.waitForSelector("#board[data-renderer]");
  const mv = (i) => p.locator(".intersection").nth(i).tap();
  const saved = () => p.evaluate(() => localStorage.getItem("yiyigo-v1"));
  const snap = async (name) => {
    await p.waitForTimeout(280);
    await p.screenshot({
      path: "artifacts/assist-" + name + ".png",
      fullPage: true,
    });
  };
  await p.tap("#assist-open");
  await tapCheck(p, "#guard-move");
  await tapCheck(p, "#live-features [data-feature=points]");
  await snap("menu");
  await p.tap("#assist-dialog [data-close]");
  await p.waitForURL(url=>!url.hash.endsWith("/assist"));
  await mv(40);
  await mv(1);
  const original = await saved();
  await mv(0);
  await p.waitForSelector("#preview-warning:visible");
  assert.equal(await saved(), original);
  assert.equal(await p.isVisible("#confirm-move"), false);
  await snap("guard");
  await p.tap("#cancel-move");
  await mv(0);
  assert.equal(await saved(), original);
  await mv(0);
  assert.notEqual(await saved(), original);
  await p.tap("#ask-coach");
  assert.match(await p.innerText("#coach-note"), /自紧气/);
  await p.tap("#coach-note .move-term");
  assert.match(await p.innerText("#term-dialog p"), /一口气/);
  await p.tap("#term-dialog [data-close]");
  await p.waitForSelector(".candidate");
  await snap("points");
  await mv(9);
  assert.match(await p.innerText("#coach-note"), /提子/);
  await p.tap("[data-dialog=new-dialog]");
  await p.tap("#new");
  await snap("confirm");
  await p.tap("#confirm-action button[value=cancel]");
  await p.tap("#new-dialog [data-close]");
  await p.waitForURL((url) => !url.hash.includes("new"));
  await p.evaluate(() =>
    localStorage.setItem(
      "yiyigo-v1",
      JSON.stringify({ sgf: "(;SZ[9];B[ee];W[ba])", opponent: "bot" }),
    ),
  );
  await p.reload();
  await p.waitForSelector('#board[data-stone-count="2"]');
  await p.tap("#ask-coach");
  await p.tap("#assist-open");
  assert.ok(await p.isChecked("#guard-move"));
  await tapCheck(p, "#try-first");
  await p.tap("#assist-dialog [data-close]");
  await p.waitForURL(url=>!url.hash.endsWith("/assist"));
  const bot = await saved();
  await mv(0);
  await p.waitForSelector("#preview-warning:visible");
  await mv(44);
  await p.waitForSelector("#confirm-move:visible");
  await mv(0);
  assert.equal(await saved(), bot);
  await snap("coach");
  for (const [width, height] of [
    [320, 568],
    [390, 844],
    [820, 1180],
    [1180, 820],
  ]) {
    await p.setViewportSize({ width, height });
    await p.waitForTimeout(300);
    const fit = await p.evaluate(() => {
      const r = document
        .querySelector("#preview-warning")
        .getBoundingClientRect();
      return [
        document.documentElement.scrollWidth,
        r.height,
        r.bottom,
        document.querySelector("#cancel-move").getBoundingClientRect().bottom,
      ];
    });
    console.log(width, height, fit);
    assert.ok(fit[0] <= width + 1 && fit[1] > 25 && fit[3] <= height + 1);
  }
  await snap("tablet");
  await mv(0);
  await p.waitForSelector('#move:text("第 5 手")', { timeout: 25000 });
  await p.tap("#review-tab");
  await p.waitForSelector("#next:enabled");
  await p.tap("#next");
  await p.tap("#assist-open");
  assert.equal(await p.isVisible("#guard-move"), false);
  await tapCheck(p, "#live-features [data-feature=points]");
  await p.tap("#assist-dialog [data-close]");
  await p.waitForURL(url=>!url.hash.endsWith("/assist"));
  if (!(await p.isVisible("#coach"))) await p.tap("#ask-coach");
  await p.waitForSelector(".candidate");
  await p.setViewportSize({ width: 390, height: 844 });
  await snap("review");
  assert.deepEqual(errors, []);
});
