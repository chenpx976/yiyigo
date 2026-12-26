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
