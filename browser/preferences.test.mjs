import { test } from "node:test";
import assert from "node:assert/strict";
import { preview } from "vite";
import { chromium } from "playwright";

test(
  "mobile SPA keeps drafts separate and uses the selected profiles in each worker",
  { timeout: 90000 },
  async (t) => {
    const server = await preview({
      base: "/yi/",
      preview: { host: "127.0.0.1", port: 0 },
    });
    t.after(() => server.close());
    const browser = await chromium.launch({
      args: ["--enable-unsafe-swiftshader"],
    });
    t.after(() => browser.close());
    const p = await browser.newPage({
      viewport: { width: 390, height: 844 },
      isMobile: true,
      hasTouch: true,
    });
    p.setDefaultTimeout(12000);
    const errors = [];
    p.on("pageerror", (e) => errors.push(e.message));
    const url = "http://127.0.0.1:" + server.httpServer.address().port + "/yi/";
    await p.goto(url);
    await p.waitForSelector("#board[data-renderer]");
    await p.waitForFunction(() => navigator.serviceWorker.controller !== null);
    const pick = async (name, value) =>
      p.check('[name="' + name + '"][value="' + value + '"]');
    const tap = (s) => p.tap(s);
    const settings = () => tap("[data-dialog=settings-dialog]");
    const openGame = () => tap("[data-dialog=new-dialog]");
    const back = async () => {
      await p.goBack();
      await p.waitForSelector("dialog[open]", { state: "hidden" });
    };
    const shot = async (name) => {
      assert.equal(
        await p.evaluate(() => {
          const d = document.querySelector("dialog[open]");
          return d.scrollWidth <= d.clientWidth + 1;
        }),
        true,
      );
      await p.waitForTimeout(350);
      await p.screenshot({ path: "artifacts/" + name + ".png" });
    };
    await p.locator(".intersection").nth(40).tap();
    const saved = await p.evaluate(() => localStorage.getItem("yiyigo-v1"));
    const board = await p.locator("#board canvas").elementHandle();
    await openGame();
    await pick("opponent", "bot");
    await pick("size", "13");
    await pick("new-level", "b15");
    await shot("new-game-mobile");
    await back();
    assert.equal(
      await p.evaluate(() => localStorage.getItem("yiyigo-v1")),
      saved,
    );
    await settings();
    assert.ok(await p.isChecked("[name=play-level][value=b6]"));
    await pick("play-level", "local");
    await tap("[data-section=review]");
    await pick("review-level", "b15");
    await pick("review-depth", "deep");
    await shot("ai-settings-mobile");
    await tap("#engine-download");
    await p.waitForSelector("#engine-state:text('试算通过')", {
      timeout: 30000,
    });
    assert.match(await p.innerText("#engine-state"), /b15/);
    await tap("[data-section=general]");
    assert.doesNotMatch(
      await p.innerText("#pwa-update-status"),
      /新版本已准备好/,
    );
    await shot("preferences-general");
    await back();
    await openGame();
    assert.ok(await p.isChecked("[name=size][value='9']"));
    assert.ok(await p.isChecked("[name=opponent][value=human]"));
    await pick("opponent", "bot");
    assert.ok(await p.isChecked("[name=new-level][value=local]"));
    p.once("dialog", (d) => d.accept());
    await tap("#new");
    await p.waitForURL((url) => !url.hash.endsWith("/new"));
    await p.locator(".intersection").nth(40).tap();
    await p.waitForSelector('#coach-engine:text("本地规则")');
    await p.waitForSelector('#board[data-stone-count="2"]');
    await tap("#review-tab");
    await p.waitForSelector("#next:enabled");
    await tap("#menu-games-button");
    await shot("record-picker-mobile");
    await tap("#menu-games input[value='3']");
    await p.waitForFunction(
      () => document.querySelector("#timeline").max === "43",
    );
    await tap("#next");
    await tap("#ask-coach");
    await p.waitForSelector('#coach-engine:text("KataGo b15")');
    await settings();
    assert.ok(await p.isChecked("[name=review-depth][value=deep]"));
    await back();
    await p.goBack();
    await p.waitForSelector('#board[data-stone-count="2"]');
    await p.goForward();
    await p.waitForSelector("#next:enabled");
    assert.ok(await board.evaluate((e) => e.isConnected));
    await p.goto(url + "#review/settings");
    await p.reload();
    await p.waitForSelector("#settings-dialog[open]");
    assert.match(p.url(), /#review\/settings$/);
    assert.ok(await p.isChecked("[name=review-level][value=b15]"));
    await tap("[data-section=play]");
    assert.ok(await p.isChecked("[name=play-level][value=local]"));
    await tap("#settings-dialog [data-close]");
    await p.waitForURL((url) => url.hash === "#review");
    await tap("#play-tab");
    await p.setViewportSize({ width: 320, height: 568 });
    await openGame();
    await pick("new-level", "b15");
    await pick("new-depth", "deep");
    await p.locator("#new").scrollIntoViewIfNeeded();
    assert.ok(await p.isChecked("[name=new-depth][value=deep]"));
    await shot("new-game-small");
    await tap("#new-dialog [data-close]");
    await p.waitForURL((url) => url.hash === "#play");
    assert.equal(await p.getAttribute("#board", "data-stone-count"), "2");
    assert.deepEqual(errors, []);
  },
);
