import { choose, startBot } from "./menu.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { createServer, preview } from "vite";
import { readdirSync } from "node:fs";

async function more(p) {
  if (
    (await p.isVisible("#coach-ask")) &&
    (await p.getAttribute("#coach-ask", "aria-expanded")) === "false"
  )
    await p.click("#coach-ask");
}

async function setup(t, dev = false) {
  const server = dev
    ? await createServer({
        base: "/yi/",
        server: { port: 0, host: "127.0.0.1" },
      })
    : await preview({ base: "/yi/", preview: { port: 0, host: "127.0.0.1" } });
  if (dev) await server.listen();
  t.after(() => server.close());
  const browser = await chromium.launch({
    args: ["--enable-unsafe-swiftshader"],
  });
  t.after(() => browser.close());
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 },
    reducedMotion: "reduce",
  });
  const errors = [];
  page.setDefaultTimeout(8500);
  page.on("console", (m) => {
    if (m.text().includes("KataGo")) console.log(m.text().slice(0, 350));
  });
  page.on("pageerror", (e) => errors.push(String(e)));
  t.after(() => assert.deepEqual(errors, []));
  await page.goto(
    "http://127.0.0.1:" + server.httpServer.address().port + "/yi/",
  );
  await page.waitForSelector("#board[data-renderer]");
  return page;
}

test(
  "bundled KataGo runs all four networks on all board sizes",
  { timeout: 60000 },
  async (t) => {
    const p = await setup(t);
    const results = await p.evaluate(
      async (file) => {
        const worker = new Worker("./assets/" + file, { type: "module" });
        const out = [];
        for (const n of [9, 13, 19])
          for (const level of ["b6", "b10", "b15", "b20"]) {
            const position = {
              board: Array(n * n).fill(0),
              turn: 1,
              n,
              history: [],
              passes: 0,
              ended: false,
              captures: [0, 0, 0],
            };
            const result = await new Promise((resolve, reject) => {
              worker.onmessage = (e) => resolve(e.data);
              worker.onerror = (e) => reject(Error(e.message));
              worker.postMessage({
                position,
                id: 1,
                level,
                depth: level === "b20" ? "quick" : "standard",
                base: location.href,
              });
            });
            out.push({ n, level, ...result });
          }
        worker.terminate();
        return out;
      },
      readdirSync("dist/assets").find((x) => x.startsWith("bot.worker")),
    );
    for (const r of results) {
      assert.ok(r.batchSize > 1);
      assert.equal(Object.keys(r.territory.after).length, r.n * r.n);
      assert.equal(r.engine, r.level, JSON.stringify(r));
      assert.ok(Number.isInteger(r.move) && r.move >= 0 && r.move < r.n * r.n);
      assert.ok(
        r.win > 0 && r.win < 1 && Math.abs(r.lead) < 30,
        JSON.stringify(r),
      );
    }
  },
);

test(
  "coach hints, variations, offline inference and review preserve the original",
  { timeout: 90000 },
  async (t) => {
    const p = await setup(t);
    await p.evaluate(() => navigator.serviceWorker.ready);
    await p.waitForFunction(() => navigator.serviceWorker.controller !== null);
    const play = (i) => p.locator(".intersection").nth(i).click();
    const save = () => p.evaluate(() => localStorage.getItem("yiyigo-v1"));
    for (const i of [40, 39, 0, 31, 8, 41]) await play(i);
    const saved = await save();
    await p.click("#ask-coach");
    assert.match(await p.innerText("#coach-note"), /D5、E6.*只剩 E4/);
    const marks = p.locator(".coach-mark");
    assert.equal(await marks.count(), 5);
    assert.equal(
      await p.locator(".coach-mark[data-kind=target]").getAttribute("data-key"),
      "E4",
    );
    await p
      .locator("#coach-note button")
      .filter({ hasText: "E5" })
      .first()
      .click();
    assert.equal(
      await p.locator(".coach-mark.focused").getAttribute("data-key"),
      "E5",
    );
    await p.click("#coach-guide");
    const start = await p
      .locator(".coach-mark.focused")
      .getAttribute("data-key");
    await p.waitForFunction(
      (key) =>
        document.querySelector(".coach-mark.focused")?.dataset.key !== key,
      start,
    );
    await p.screenshot({ path: "artifacts/coach-guide.png" });
    await p.click("#coach-guide");
    assert.equal(await p.locator(".coach-mark.focused").count(), 0);
    assert.equal(await save(), saved);
    await p.getByText("不救会怎样", { exact: true }).click();
    assert.match(await p.innerText("#coach-note"), /提掉 1 子/);
    await p.locator("#coach").getByText("回到原局", { exact: true }).click();
    await p.getByText("试下 E4", { exact: true }).click();
    assert.match(await p.innerText("#coach-note"), /救出.*3 口气/);
    await p.locator("#coach").getByText("回到原局", { exact: true }).click();
    assert.equal(await save(), saved);
    await more(p);
    await p.fill("#coach-query", "白为什么下在 F5，我该怎么应对？");
    await p.press("#coach-query", "Enter");
    assert.match(
      await p.innerText("#coach-note"),
      /E5.*只剩 E4.*\n.*E4.*3 口气/,
    );
    await p.screenshot({ path: "artifacts/coach-response.png" });
    await more(p);
    await p.click("#coach-hint");
    await p.getByText("圈出棋块", { exact: true }).click();
    assert.match(await p.innerText("#coach-note"), /E4/);
    await p.screenshot({ path: "artifacts/coach-hint.png", fullPage: true });
    await p.getByText("看推荐点", { exact: true }).click();
    await p.waitForSelector("#coach-engine:text('KataGo b6')");
    await p.getByText("试下这手", { exact: true }).click();
    await p.waitForSelector('#board[data-stone-count="7"]');
    await p.getByText("看对方应手", { exact: true }).click();
    await p.locator("#coach").getByText("回到原局", { exact: true }).click();
    assert.equal(await save(), saved);
    await p.waitForSelector('#board[data-stone-count="6"]');
    await p.context().setOffline(true);
    await p.reload();
    await p.waitForSelector('#board[data-stone-count="6"]');
    await p.click("#ask-coach");
    await p.getByText("推荐下一手", { exact: true }).click();
    await p.waitForSelector("#coach-engine:text('KataGo b6')");
    await more(p);
    await p.click("#coach-point");
    await play(49);
    assert.equal(await save(), saved);
    assert.match(await p.innerText("#coach-note"), /3 口气/);
    await more(p);
    await p.fill("#coach-query", "E4 能下吗");
    await p.press("#coach-query", "Enter");
    assert.match(await p.innerText("#coach-note"), /3 口气/);
    await p.getByText("试下这手", { exact: true }).click();
    await p.locator("#coach").getByText("回到原局", { exact: true }).click();
    assert.equal(await save(), saved);
    await play(60);
    await play(49);
    await p.click("#pass");
    await p.click("#pass");
    await p.getByText(/第 7 手 · 下一手被提/).click();
    await p.getByText("对比小弈下法", { exact: true }).click();
    await p.waitForSelector("#coach-engine:text('KataGo b6')");
    await p.setViewportSize({ width: 1366, height: 900 });
    await p.screenshot({ path: "artifacts/coach-review.png", fullPage: true });
    await p.locator("#coach").getByText("回到原局", { exact: true }).click();
    await p.getByText(/第 7 手 · 下一手被提/).click();
    await p.locator("#coach").getByText("专项练习", { exact: true }).click();
    await p.click("#leave-course");
    await p.waitForSelector('#board[data-stone-count="7"]');
  },
);

test(
  "offline fallback, manual retry, verification and offline replay",
  { timeout: 30000 },
  async (t) => {
    const p = await setup(t);
    await p.waitForFunction(() => navigator.serviceWorker.controller !== null);
    await p.context().setOffline(true);
    await startBot(p, "b10");
    await p.locator(".intersection").nth(40).click();
    await p.waitForSelector('#board[data-stone-count="2"]');
    assert.match(await p.innerText("#coach-engine"), /降级.*RAVE/);
    await p.click('.header-tools [data-dialog="settings-dialog"]');
    assert.match(await p.innerText("#engine-error"), /b10/);
    await p.click("#engine-download");
    await p.waitForSelector("#engine-state:text('未就绪')");
    assert.match(await p.innerText("#engine-error"), /下载或保存失败/);
    await p.context().setOffline(false);
    await p.click("#engine-download");
    await p.waitForSelector("#engine-state:text('试算通过')", {
      timeout: 20000,
    });
    assert.equal(
      await p.locator("#engine-progress").evaluate((e) => e.value),
      100,
    );
    await p.screenshot({ path: "artifacts/coach-download.png" });
    await p.keyboard.press("Escape");
    await p.click("#undo");
    await p.waitForSelector('#board[data-stone-count="0"]');
    await p.context().setOffline(true);
    await p.reload();
    await p.waitForSelector("#board[data-renderer]");
    await p.click("#ask-coach");
    await p.locator(".intersection").nth(40).click();
    await p.waitForSelector("#coach-engine:text('KataGo b10')");
    assert.doesNotMatch(await p.innerText("#coach-engine"), /降级/);
  },
);

test(
  "dev server uses the selected network in a real game",
  { timeout: 30000 },
  async (t) => {
    const p = await setup(t, true);
    await startBot(p, "b6");
    await p.locator(".intersection").nth(40).click();
    await p.waitForSelector('#board[data-stone-count="2"]');
    assert.equal(await p.innerText("#coach-engine"), "KataGo b6");
    assert.match(
      await p.innerText("#coach-note"),
      /第 1 手.*黑E5.*\n第 2 手.*白/,
    );
    await p.click("#coach-close");
    await p.click("#review-tab");
    await p.waitForSelector("#next:enabled");
    await p.click("#next");
    await p.click("#ask-coach");
    await more(p);
    await p.click("#coach-hint");
    await p.getByText("看推荐点", { exact: true }).click();
    await p.waitForSelector("#coach-engine:text('KataGo b10')");
    await p.click("#play-tab");
    await p.waitForSelector('#board[data-stone-count="2"]');
  },
);

test(
  "phone coach keeps moves, explanations and controls in one viewport",
  { timeout: 60000 },
  async (t) => {
    const p = await setup(t);
    const check = async (mode = "play") => {
      await p.evaluate(
        () =>
          new Promise((r) =>
            requestAnimationFrame(() => requestAnimationFrame(r)),
          ),
      );
      const state = await p.evaluate((mode) => {
        const selectors = [
          ".board-wrap",
          "#coach-note",
          "#coach-actions button",
          "#coach-tools button",
          "#coach header button",
          "#status",
          mode === "review" ? "#review-panel" : "#play-panel",
        ];
        const outside = Array.from(
          document.querySelectorAll(selectors.join(",")),
        )
          .filter((item) => {
            const b = item.getBoundingClientRect();
            return (
              b.width &&
              b.height &&
              (b.top < 0 ||
                b.left < 0 ||
                b.right > innerWidth + 1 ||
                b.bottom > innerHeight + 1)
            );
          })
          .map((x) => x.id || x.textContent);
        const note = document.querySelector("#coach-note");
        return {
          size: [innerWidth, innerHeight],
          outside,
          scroll: [scrollX, scrollY],
          extra: [
            document.documentElement.scrollWidth - innerWidth,
            document.documentElement.scrollHeight - innerHeight,
          ],
          lines:
            note.clientHeight / parseFloat(getComputedStyle(note).lineHeight),
          height: note.clientHeight,
          content: note.scrollHeight,
          paging: !document.querySelector("#coach-page").hidden,
        };
      }, mode);
      assert.deepEqual(state.outside, [], JSON.stringify(state));
      assert.deepEqual(state.scroll, [0, 0]);
      assert.deepEqual(state.extra, [0, 0], JSON.stringify(state));
      assert.ok(
        state.lines >= 2 && Number.isInteger(state.lines),
        JSON.stringify(state),
      );
      if (state.content > state.height + 1)
        assert.ok(state.paging, JSON.stringify(state));
    };
    await startBot(p, "b10");
    for (const [j, i] of [40, 20, 60].entries()) {
      await p.locator(".intersection").nth(i).click();
      await p.waitForFunction(
        (n) =>
          document.querySelector("#move").innerText.includes("第 " + n + " 手"),
        2 * j + 3,
      );
      assert.equal(await p.innerText("#coach-engine"), "KataGo b10");
      assert.match(await p.innerText("#coach-note"), /[？?]|对方已经停/);
      assert.ok(
        await p
          .locator("#coach-actions button")
          .first()
          .innerText()
          .then((text) => text === "我来试试"),
      );
      await check();
    }
    const sizes = [
      [390, 844],
      [375, 667],
      [320, 568],
      [360, 740],
      [430, 932],
      [844, 390],
      [667, 375],
      [390, 664],
      [568, 320],
      [393, 727],
    ];
    for (const [width, height] of sizes) {
      await p.setViewportSize({ width, height });
      await check();
      if (height === 844 || width === 844) {
        await p.waitForTimeout(250);
        await p.screenshot({ path: "artifacts/coach-play-" + width + ".png" });
      }
    }
    await p.click("#coach-ask");
    await more(p);
    await p.fill("#coach-query", "谁领先");
    await p.press("#coach-query", "Enter");
    await p.waitForSelector("#coach-note:text('胜率')");
    await p.setViewportSize({ width: 320, height: 568 });
    await check();
    // Keep pagination deterministic across different network suggestions.
    await p.locator("#coach-note").evaluate((n) => {
      n.textContent = n.textContent.repeat(3);
    });
    await p.waitForSelector("#coach-page");
    const before = await p.locator(".board-wrap").boundingBox();
    await p.click("#coach-page");
    assert.ok(await p.locator("#coach-note").evaluate((n) => n.scrollTop > 0));
    assert.deepEqual(await p.locator(".board-wrap").boundingBox(), before);
    await more(p);
    await p.click("#coach-review");
    await check();
    await p.click("#review-tab");
    await p.waitForSelector("#next:enabled");
    await p.click("#ask-coach");
    for (const [width, height] of sizes) {
      await p.setViewportSize({ width, height });
      await check("review");
    }
  },
);

async function controlledSpeech(p) {
  await p.evaluate(() => {
    window.SpeechSynthesisUtterance = class {
      constructor(text) {
        this.text = text;
      }
    };
    speechSynthesis.getVoices = () => [{ lang: "zh-CN", localService: true }];
    speechSynthesis.speak = (phrase) => {
      window.utterance = phrase;
    };
    speechSynthesis.cancel = () => {};
    speechSynthesis.dispatchEvent(new Event("voiceschanged"));
  });
}

test("speech start events follow references and play a reversible three-move line", async (t) => {
  const p = await setup(t);
  await controlledSpeech(p);
  for (const i of [40, 39, 0, 31, 8, 41])
    await p.locator(".intersection").nth(i).click();
  const saved = await p.evaluate(() => localStorage.getItem("yiyigo-v1"));
  await p.click("#ask-coach");
  await p.check('#board-features [data-feature="points"]');
  await p.waitForSelector(".candidate[data-rank='0']");
  await p.click("#coach-read");
  assert.equal(await p.locator(".coach-mark.focused").count(), 0);
  const state = () =>
    p.evaluate(() => {
      const u = window.utterance;
      u.onstart();
      return {
        text: u.text,
        active: document.querySelector(".coach-mark.focused")?.dataset.key,
        count: Number(document.querySelector("#board").dataset.stoneCount),
      };
    });
  const advance = () => p.evaluate(() => window.utterance.onend());
  const steps = [];
  for (
    let i = 0;
    i < 35 && (await p.innerText("#coach-read")) === "停止";
    i++
  ) {
    const step = await state();
    const key = step.text.match(/^[A-HJ-T]\d+/)?.[0];
    if (key) assert.equal(step.active, key, JSON.stringify(step));
    steps.push(step);
    if (step.count === 8 && key)
      await p.screenshot({ path: "artifacts/coach-spoken.png" });
    await advance();
  }
  assert.deepEqual(
    steps
      .filter((s) => s.active === "E4")
      .slice(0, 2)
      .map((s) => s.count),
    [6, 7],
  );
  assert.ok(
    steps.some((s) => s.count === 9),
    JSON.stringify(steps),
  );
  await p.waitForSelector('#board[data-stone-count="6"]');
  assert.equal(
    await p.locator(".coach-mark[data-rank='0']").getAttribute("data-score"),
    "100",
  );
  await p.click("#coach-read");
  for (let i = 0; i < 15; i++) {
    if ((await state()).count === 7) break;
    await advance();
  }
  await p.waitForSelector('#board[data-stone-count="7"]');
  await p.click("#coach-read");
  await p.waitForSelector('#board[data-stone-count="6"]');
  await advance();
  assert.equal(await p.locator(".coach-mark.focused").count(), 0);
  assert.equal(
    await p.evaluate(() => localStorage.getItem("yiyigo-v1")),
    saved,
  );
});

test("record commentary follows the cursor and distinguishes actual continuations", async (t) => {
  const p = await setup(t);
  await p.click("#review-tab");
  await p.waitForSelector("#next:enabled");
  await p.getByText("AI 讲解", { exact: true }).click();
  await p.click("#next");
  await p.click("#next");
  await p.click("#next");
  await p.waitForSelector("#coach-engine:text('KataGo')", { timeout: 20000 });
  assert.match(await p.innerText("#coach-note"), /第 3 手.*\n小弈建议/);
  await p.screenshot({ path: "artifacts/coach-record.png" });
  await p.setViewportSize({ width: 320, height: 568 });
  await p.waitForTimeout(100);
  assert.equal(
    await p.evaluate(
      () => document.documentElement.scrollHeight <= innerHeight,
    ),
    true,
  );
  await p.screenshot({ path: "artifacts/coach-record-small.png" });
  await p.setViewportSize({ width: 390, height: 844 });
  const cursor = await p.inputValue("#timeline");
  await p.getByText("实战后续", { exact: true }).click();
  assert.match(await p.innerText("#coach-note"), /第 4 手/);
  await p.getByText("下一手实战", { exact: true }).click();
  assert.match(await p.innerText("#coach-note"), /第 5 手/);
  await p.locator("#coach").getByText("回到原局", { exact: true }).click();
  assert.equal(await p.inputValue("#timeline"), cursor);
  await p.click("#prev");
  assert.match(await p.innerText("#coach-note"), /第 2 手/);
});

test(
  "automatic lessons wait for the final phrase, restore the record and reject stale events",
  { timeout: 55000 },
  async (t) => {
    const p = await setup(t);
    await controlledSpeech(p);
    await p.click("#review-tab");
    await p.waitForSelector("#auto:enabled");
    await choose(p, "playback-mode", "replay");
    await p.click("#auto");
    await choose(p, "playback-mode", "lesson");
    await p.click("#auto");
    const cursor = () => p.inputValue("#timeline");
    const active = () => p.getAttribute("#auto", "aria-pressed");
    const speaking = () =>
      p.waitForSelector("#coach[data-playing]", { timeout: 15000 });
    await speaking();
    assert.equal(await p.innerText("#auto"), "暂停讲解");
    assert.equal(await cursor(), "1");
    await p.waitForTimeout(1050);
    assert.equal(await cursor(), "1");
    assert.equal(await active(), "true");
    await p.evaluate(() => {
      window.utterance.onend();
      window.utterance.onstart();
    });
    await p.screenshot({ path: "artifacts/coach-auto.png" });
    const counts = await p.evaluate(() => {
      const counts = [];
      while (
        document.querySelector("#coach").hasAttribute("data-playing") &&
        counts.length < 50
      ) {
        const u = window.utterance;
        u.onstart();
        counts.push(+document.querySelector("#board").dataset.stoneCount);
        u.onend();
      }
      return counts;
    });
    assert.ok(counts.includes(4), JSON.stringify(counts));
    assert.equal(await cursor(), "1");
    assert.equal(await p.getAttribute("#board", "data-stone-count"), "1");
    await p.waitForFunction(
      () => document.querySelector("#timeline").value === "2",
    );
    await speaking();
    await p.click("#auto");
    await p.evaluate(() => window.utterance.onend());
    await p.waitForTimeout(850);
    assert.equal(await cursor(), "2");
    assert.equal(await active(), "false");
    await p.click("#auto");
    await speaking();
    await p.evaluate(() => window.utterance.onerror());
    assert.equal(await active(), "false");
    assert.match(await p.innerText("#coach-engine"), /暂停/);
    await p.click("#auto");
    await p.click("#next");
    assert.equal(await active(), "false");
    assert.equal(await cursor(), "3");
    await p.locator("#timeline").evaluate((e) => {
      e.value = e.max;
      e.dispatchEvent(new Event("input"));
      e.dispatchEvent(new Event("change"));
    });
    await p.click("#auto");
    await speaking();
    await p.evaluate(() => {
      for (
        let i = 0;
        i < 50 && document.querySelector("#coach").hasAttribute("data-playing");
        i++
      )
        window.utterance.onend();
    });
    assert.equal(await active(), "false");
    assert.equal(await cursor(), await p.getAttribute("#timeline", "max"));
  },
);

test("phone rehearsal does not play until confirmed", async (t) => {
  const p = await setup(t);
  await startBot(p, "local");
  const hits = p.locator(".intersection");
  await hits.nth(40).click();
  await p.waitForSelector('#board[data-stone-count="2"]');
  const saved = () => p.evaluate(() => localStorage.getItem("yiyigo-v1"));
  const before = await saved();
  const action = (name) =>
    p.locator("#coach-actions").getByText(name, { exact: true }).click();
  await action("给点提示");
  await action("我来试试");
  await hits.nth(40).click();
  assert.match(await p.innerText("#coach-note"), /换个空点/);
  const target = await hits.evaluateAll((es) =>
    es.findIndex((e) => e.getAttribute("aria-label").includes("空点")),
  );
  await hits.nth(target).click();
  await p.waitForSelector('#board[data-stone-count="3"]');
  assert.equal(await saved(), before);
  await p.screenshot({ path: "artifacts/coach-rehearse.png" });
  await action("换个点");
  await p.waitForSelector('#board[data-stone-count="2"]');
  await hits.nth(target).click();
  await action("就下这里");
  await p.waitForSelector('#board[data-stone-count="4"]');
  assert.notEqual(await saved(), before);
});

test("guessing and digest follow the record without writing to play", async (t) => {
  const p = await setup(t);
  await controlledSpeech(p);
  await p.click("#review-tab");
  await p.waitForSelector("#next:enabled");
  await choose(p, "playback-mode", "quiz");
  await p.click("#speed");
  await p.click("#auto");
  await p.waitForSelector('#coach-note:text("猜猜看")');
  await p.screenshot({ path: "artifacts/coach-quiz.png" });
  await p.locator(".intersection").nth(0).click();
  await p.waitForSelector("#coach[data-playing]");
  await p.evaluate(() => window.utterance.onstart());
  assert.match(await p.innerText("#coach-caption"), /你选了|猜中/);
  assert.equal(await p.evaluate(() => window.utterance.rate), 1.125);
  assert.equal(await p.inputValue("#timeline"), "1");
  await p.click("#auto");
  await p.click("#next");
  await choose(p, "playback-mode", "highlights");
  await p.click("#auto");
  await p.waitForSelector("#coach[data-playing]");
  assert.ok(Number(await p.inputValue("#timeline")) > 2);
  await p.evaluate(() => window.utterance.onstart());
  assert.match(await p.innerText("#coach-caption"), /跳过/);
  await p.click("#auto");
  await p.click("#play-tab");
  assert.equal(await p.getAttribute("#board", "data-stone-count"), "0");
});
