import { test } from "node:test";
import assert from "node:assert/strict";
import { preview } from "vite";
import { chromium, webkit } from "playwright";
import { startBot, tapCheck } from "./menu.mjs";

test("preview compares legal positions, retargets and confirms only once", async (t) => {
  const s = await preview({
    base: "/yi/",
    preview: { host: "127.0.0.1", port: 0 },
  });
  t.after(() => s.close());
  const b = await (process.env.TEST_WEBKIT ? webkit : chromium).launch();
  t.after(() => b.close());
  const p = await b.newPage({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });
  p.setDefaultTimeout(12000);
  const errors = [];
  p.on("pageerror", (error) => errors.push(error.message));
  await p.goto("http://127.0.0.1:" + s.httpServer.address().port + "/yi/");
  await p.waitForSelector("#board[data-renderer]");
  const save = () => p.evaluate(() => localStorage.getItem("yiyigo-v1"));
  const hit = (i) => p.locator(".intersection").nth(i).tap();
  const shot = async (name) => {
    await p.waitForTimeout(300);
    await p.screenshot({
      path: "artifacts/preview-" + name + ".png",
      fullPage: true,
    });
  };
  const count = (n) =>
    p.waitForSelector('#board[data-stone-count="' + n + '"]');
  await hit(0);
  await hit(1);
  await hit(40);
  await p.tap("#move-mode");
  const three = await save();
  await hit(9);
  assert.equal(await p.getAttribute("[data-ghost]", "data-ghost"), "2");
  assert.equal(await p.textContent("#preview-taken"), "1 子");
  await p.tap("#compare-move");
  assert.match(
    await p.locator(".intersection").nth(0).getAttribute("aria-label"),
    /空点/,
  );
  await p.keyboard.press("Escape");
  assert.match(
    await p.locator(".intersection").nth(0).getAttribute("aria-label"),
    /黑棋/,
  );
  assert.equal(await save(), three);
  await p.tap("#move-mode");
  for (let i = 0; i < 3; i++) await p.tap("#undo");
  await startBot(p, "b15", true);
  await hit(40);
  await count(2);
  await p.waitForSelector("#win-meter:visible");
  await p.tap("#board-features [data-feature=points]");
  await p.waitForSelector('.candidate[data-score="100"]');
  await p.tap("#move-mode");
  await shot("coach");
  const before = await save();
  const candidate = p
    .locator('.intersection:has(.candidate[data-score="100"])')
    .first();
  await candidate.tap();
  assert.match(await p.innerText("#preview-stats"), /100 分/);
  await shot("phone");
  await p.tap("#compare-move");
  await count(3);
  assert.equal(await save(), before);
  const other = await p
    .locator(".intersection")
    .evaluateAll((els) =>
      els.findIndex(
        (e) =>
          e.getAttribute("aria-label").includes("空点") &&
          !e.querySelector(".candidate"),
      ),
    );
  await hit(other);
  await count(2);
  assert.equal(await p.locator("[data-ghost]").count(), 1);
  assert.equal(
    await p.locator(".intersection").nth(other).getAttribute("data-ghost"),
    "1",
  );
  for (const [width, height, name] of [
    [375, 667],
    [320, 568],
    [844, 390],
    [820, 1180, "portrait"],
    [1180, 820, "tablet"],
  ]) {
    await p.setViewportSize({ width, height });
    await p.waitForTimeout(220);
    if (name) await shot(name);
    const metrics = await p.evaluate(() => {
      const r = document.getElementById("confirm-move").getBoundingClientRect();
      return [
        document.documentElement.scrollWidth,
        document.documentElement.scrollHeight,
        r.bottom,
        r.height,
      ];
    });
    console.log(width, height, metrics);
    assert.ok(
      metrics[0] <= width + 1 &&
        metrics[1] <= height + 1 &&
        metrics[2] <= height &&
        metrics[3] >= 30,
    );
  }
  await p.tap("#compare-move");
  await count(3);
  await p.tap("#cancel-move");
  await count(2);
  assert.equal(await save(), before);
  await shot("full");
  await candidate.tap();
  await p.tap("#compare-move");
  await p.tap("#confirm-move");
  await count(4);
  assert.notEqual(await save(), before);
  await p.tap("#undo");
  await count(2);
  await hit(other);
  await p.tap("#review-tab");
  await p.waitForSelector("#next:enabled");
  assert.equal(await p.isVisible("#move-preview"), false);
  assert.equal(await p.isVisible("#move-mode"), false);
  await p.tap("#play-tab");
  await count(2);
  await p.reload();
  await count(2);
  assert.equal(await p.getAttribute("#move-mode", "aria-pressed"), "true");
  await p.tap("[data-dialog=settings-dialog]");
  assert.ok(await p.isChecked("[name=placement][value=preview]"));
  await p.tap("[data-section=general]");
  await tapCheck(p, "#danger-setting", false);
  await p.tap("#settings-dialog [data-close]");
  assert.equal(await p.isChecked("#danger-toggle"), false);
  await hit(other);
  await p.tap("#cancel-move");
  assert.deepEqual(errors, []);
});
