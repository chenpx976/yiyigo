import { test } from "node:test";
import assert from "node:assert/strict";
import { webkit, chromium } from "playwright";
import { preview } from "vite";
import { startBot } from "./menu.mjs";
test(
  "dynamic search budget is visible after touch play",
  { timeout: 120000 },
  async (t) => {
    const server = await preview({
      base: "/yi/",
      preview: { host: "127.0.0.1", port: 0 },
    });
    t.after(() => server.close());
    const gpu = !!process.env.TEST_WEBKIT;
    const browser = await (gpu
      ? webkit.launch()
      : chromium.launch({
          args: ["--disable-webgpu", "--enable-unsafe-swiftshader"],
        }));
    t.after(() => browser.close());
    for (const [width, height, model] of [
      [390, 844, "b10"],
      [1180, 820, "b20"],
    ]) {
      const p = await browser.newPage({
        viewport: { width, height },
        hasTouch: true,
        isMobile: true,
        serviceWorkers: "block",
      });
      const errors = [];
      p.on("pageerror", (err) => errors.push(err.message));
      await p.goto(
        "http://127.0.0.1:" + server.httpServer.address().port + "/yi/",
      );
      await p.waitForSelector("#board[data-renderer]");
      await startBot(p, model, true);
      if (model === "b20")
        await p.waitForFunction(
          () => document.querySelector("#b20-transfer progress").value === 100,
        );
      await p.locator(".intersection").nth(40).tap();
      await p.waitForSelector('#board[data-stone-count="2"]', {
        timeout: 55000,
      });
      const badge = ".arena-head .engine-badge";
      await p.tap(badge);
      await p.waitForSelector("#metric-info:visible");
      const info = await p.innerText("#metric-info");
      const detail = await p.innerText("#engine-detail");
      console.log(width, detail, info, await p.innerText(".metric-values"));
      assert.match(detail, new RegExp("实际使用 KataGo " + model));
      assert.match(detail, gpu ? /WebGPU/ : /WASM/);
      const cap = info.match(/动态预算 (\d+) 次/);
      assert.ok(cap);
      const visits = Number(
        await p.locator(".metric-values b").nth(1).innerText(),
      );
      assert.ok(visits > 0 && visits <= Number(cap[1]));
      const box = await p.locator("#engine-popover").boundingBox();
      assert.ok(
        box.x >= 0 &&
          box.x + box.width <= width &&
          box.y >= 0 &&
          box.y + box.height <= height,
      );
      if (gpu)
        await p.screenshot({ path: "artifacts/budget-" + width + ".png" });
      assert.deepEqual(errors, []);
      await p.close();
    }
  },
);
