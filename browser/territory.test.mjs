import { test } from "node:test";
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { preview } from "vite";
import { startBot } from "./menu.mjs";
test(
  "touch: b20 verifies, survives offline, compares ownership and restores the board",
  { timeout: 150000 },
  async (t) => {
    const server = await preview({
      base: "/offline/",
      preview: { host: "127.0.0.1", port: 0 },
    });
    t.after(() => server.close());
    const browser = await chromium.launch({
      args: ["--enable-unsafe-webgpu", "--use-angle=metal"],
    });
    t.after(() => browser.close());
    const p = await browser.newPage({
      viewport: { width: 390, height: 844 },
      isMobile: true,
      hasTouch: true,
    });
    p.setDefaultTimeout(20000);
    const errors = [];
    p.on("pageerror", (e) => errors.push(e.message));
    await p.goto(
      "http://127.0.0.1:" + server.httpServer.address().port + "/offline/",
    );
    await p.waitForSelector("#board[data-renderer]");
    await p.waitForFunction(() => navigator.serviceWorker.controller);
    const shot = async (name) => {
      await p.waitForTimeout(450);
      await p.screenshot({ path: "artifacts/" + name + ".png" });
    };
    await p.tap("[data-dialog=settings-dialog]");
    await p.check("[name=play-level][value=b20]");
    await p.tap("#engine-download");
    await p.waitForSelector('#engine-state:text("试算通过")', {
      timeout: 80000,
    });
    const status = await p.innerText("#engine-state");
    console.log(status);
    assert.match(status, /b20.*(WebGPU|WASM)/);
    if (process.env.REQUIRE_GPU) assert.match(status, /WebGPU/);
    await shot("b20-ready");
    await p.tap("#settings-dialog [data-close]");
    await p.waitForURL((url) => !url.hash.endsWith("/settings"));
    await p.context().setOffline(true);
    await p.reload();
    await p.waitForSelector("#board[data-renderer]");
    await startBot(p, "b20");
    await p.locator(".intersection").nth(40).tap();
    await p.waitForSelector('#board[data-stone-count="2"]');
    await p.waitForSelector("#territory-open:visible");
    assert.equal(await p.innerText("#coach-engine"), "KataGo b20");
    const save = () => p.evaluate(() => localStorage.getItem("yiyigo-v1"));
    const original = await save();
    await shot("ownership-coach");
    await p.tap("#territory-open");
    await p.waitForSelector(".territory-dot");
    await shot("ownership-after");
    assert.ok(await p.isVisible("#territory-meter"));
    const markers = await p
      .locator(".territory-scale i")
      .evaluateAll((es) =>
        es.map((e) => parseFloat(e.style.getPropertyValue("--point"))),
      );
    assert.ok(markers[1] > markers[0], "white gains near E3");
    await p.setViewportSize({ width: 320, height: 568 });
    await shot("ownership-small");
    assert.ok(
      await p
        .locator("#territory-close")
        .evaluate((e) => e.getBoundingClientRect().bottom <= innerHeight),
    );
    await p.setViewportSize({ width: 390, height: 844 });
    await p.tap("#territory-swap");
    assert.equal(await p.getAttribute("#board", "data-stone-count"), "1");
    await shot("ownership-before");
    await p.tap("#territory-close");
    assert.equal(await p.getAttribute("#board", "data-stone-count"), "2");
    assert.equal(await p.locator(".territory-dot").count(), 0);
    assert.equal(await save(), original);
    await p.tap("#undo");
    assert.equal(await p.locator("#territory-open").isVisible(), false);
    await p.context().setOffline(false);
    await p.tap("#review-tab");
    await p.waitForSelector("#next:enabled");
    await p.locator("#timeline").fill("92");
    await p.locator("#timeline").dispatchEvent("change");
    if (!(await p.isVisible("#coach"))) await p.tap("#ask-coach");
    await p.tap("#territory-open");
    await p.waitForSelector(".territory-dot");
    await shot("ownership-record");
    await p.tap("#territory-swap");
    await p.tap("#territory-close");
    assert.equal(await p.inputValue("#timeline"), "92");
    assert.deepEqual(errors, []);
  },
);
