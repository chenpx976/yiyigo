import { test } from "node:test";
import assert from "node:assert/strict";
import { createReadStream, statSync } from "node:fs";
import { webkit, chromium } from "playwright";
import { preview } from "vite";
import { startBot } from "./menu.mjs";

test(
  "interrupted b20 download resumes while b10 plays and switches on the next turn",
  { timeout: 95000 },
  async (t) => {
    const path = "public/ai/g170-b20-v2.onnx";
    const size = statSync(path).size;
    const ranges = [];
    const gate = Promise.withResolvers();
    const server = await preview({
      base: "/resume/",
      preview: { host: "127.0.0.1", port: 0 },
      plugins: [
        {
          name: "interrupt-model",
          configurePreviewServer(server) {
            server.middlewares.use(async (req, res, next) => {
              if (!req.url.endsWith("g170-b20-v2.onnx")) return next();
              ranges.push(req.headers.range);
              if (ranges.length === 1) {
                // Stop mid-chunk: 4 MiB should be durable, the final 1 MiB discarded.
                res.setHeader("Content-Length", 5 * 1024 * 1024);
                createReadStream(path, { end: 5 * 1024 * 1024 - 1 }).pipe(res);
                return;
              }
              await gate.promise;
              if (res.destroyed) return;
              const start = Number(
                req.headers.range?.match(/bytes=(\d+)-/)?.[1] ?? 0,
              );
              res.writeHead(206, {
                "Content-Range":
                  "bytes " + start + "-" + (size - 1) + "/" + size,
                "Content-Length": size - start,
              });
              createReadStream(path, { start }).pipe(res);
            });
          },
        },
      ],
    });
    t.after(() => {
      gate.resolve();
      return server.close();
    });
    const gpu = !!process.env.TEST_WEBKIT;
    const b = await (gpu
      ? webkit.launch()
      : chromium.launch({
          args: ["--disable-webgpu", "--enable-unsafe-swiftshader"],
        }));
    t.after(() => b.close());
    const p = await b.newPage({
      viewport: { width: 390, height: 844 },
      isMobile: true,
      hasTouch: true,
    });
    p.on("pageerror", console.error);
    await p.goto(
      "http://127.0.0.1:" + server.httpServer.address().port + "/resume/",
    );
    await p.waitForFunction(() => !!navigator.serviceWorker.controller);
    await p.waitForSelector("#board[data-renderer]");
    await startBot(p, "b20", true);
    await p.locator(".intersection").nth(40).tap();
    await p.waitForSelector('#board[data-stone-count="2"]');
    const badge = ".arena-head .engine-badge";
    assert.match(await p.innerText(badge), /b10.*(WebGPU|WASM)/s);
    await p.tap(badge);
    await p.waitForSelector("#b20-transfer:visible");
    console.log(await p.innerText("#b20-transfer"), await p.innerText(badge));
    if (gpu) await p.screenshot({ path: "artifacts/b20-switch.png" });
    await p.tap("#engine-popover button");
    const snapshot = () => p.evaluate(() => localStorage.getItem("yiyigo-v1"));
    if (!gpu) {
      await p.reload();
      await p.waitForSelector('#board[data-stone-count="2"]');
    }
    const before = await snapshot();
    gate.resolve();
    await p.waitForFunction(
      () => document.querySelector("#b20-transfer progress").value === 100,
    );
    assert.equal(ranges[0], undefined);
    assert.ok(
      ranges.length >= 2 &&
        ranges.slice(1).every((r) => r === "bytes=4194304-"),
    );
    const requests = ranges.length;
    assert.equal(await snapshot(), before);
    await p.locator(".intersection").nth(0).tap();
    await p.waitForSelector('#board[data-stone-count="4"]');
    console.log(ranges, await p.innerText(badge));
    assert.match(await p.innerText(badge), gpu ? /b20.*WebGPU/s : /b20.*WASM/s);
    assert.equal(ranges.length, requests);
    assert.equal(
      await p.evaluate(async () => {
        const c = await caches.open("yiyigo:" + location.href + ":engine-v1");
        return (await c.keys()).filter((r) => r.url.includes("?part=")).length;
      }),
      0,
    );
  },
);
