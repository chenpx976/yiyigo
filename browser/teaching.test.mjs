import test from "node:test";
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { createServer } from "vite";

test(
  "Interactive course, saved game and replay isolation",
  { timeout: 180000 },
  async (t) => {
    const server = await createServer({
      server: { host: "127.0.0.1", port: 0 },
      logLevel: "error",
    });
    await server.listen();
    t.after(() => server.close());
    const browser = await chromium.launch({
      args: ["--enable-unsafe-swiftshader"],
    });
    t.after(() => browser.close());
    const page = await browser.newPage({
      viewport: { width: 1240, height: 810 },
      reducedMotion: "reduce",
    });
    const errors = [];
    page.on("pageerror", (e) => {
      console.error(e);
      errors.push(e.message);
    });
    page.setDefaultTimeout(6000);
    await page.goto(
      "http://127.0.0.1:" + server.httpServer.address().port + "/",
    );
    const click = (label) =>
      page.getByRole("button", { name: label, exact: true }).click();
    const stone = (key) =>
      page.locator('.intersection[aria-label^="' + key + ' "]').click();
    const lesson = async (id) => {
      await click("课程目录");
      await page.locator('[data-lesson="' + id + '"]').click();
    };
    const saved = () => page.evaluate(() => localStorage.getItem("yiyigo-v1"));
    await stone("B2");
    const before = await saved();
    await click("标记");
    await stone("A1");
    await stone("A2");
    await click("蓝");
    await click("123");
    await stone("C1");
    await click("△");
    await stone("D1");
    await click("□");
    await stone("E1");
    assert.deepEqual(
      await page
        .locator("[data-drawn]")
        .evaluateAll((nodes) => nodes.map((n) => n.dataset.drawn).sort()),
      ["1", "A", "B", "△", "□"].sort(),
    );
    assert.equal(await saved(), before);
    await click("撤销标记");
    assert.equal(await page.locator("[data-drawn]").count(), 4);
    await click("清空标记");
    await click("完成");
    await click("学围棋");
    assert.match(await page.innerText("#guide-text"), /交叉点/);
    assert.equal(await page.locator("[data-figure]").count(), 1);
    await stone("E5");
    assert.equal(await page.getAttribute("#board", "data-stone-count"), "0");
    await click("下一步");
    await page.locator('[aria-label^="A1 "][data-figure]').waitFor();
    await page.reload();
    await page.locator(".intersection").first().waitFor();
    await click("学围棋");
    assert.match(await page.innerText("#guide-text"), /角上/);
    await click("上一步");
    await page.locator('[aria-label^="C6 "][data-figure]').waitFor();
    await lesson(1);
    await click("下一步");
    await page.screenshot({ path: "artifacts/teaching-desktop.png" });
    const checkColumns = async (n) => {
      const cards = page.locator("[data-lesson]");
      assert.equal(await cards.count(), 39);
      assert.ok(
        await cards.evaluateAll((nodes) =>
          nodes.every(
            (el) =>
              el.scrollHeight <= el.clientHeight &&
              el.scrollWidth <= el.clientWidth &&
              el.querySelector("progress").offsetHeight >= 3,
          ),
        ),
      );
      const first = await cards.first().boundingBox();
      assert.equal((await cards.nth(n - 1).boundingBox()).y, first.y);
      assert.ok((await cards.nth(n).boundingBox()).y > first.y);
      assert.ok(
        await page
          .locator("#lessons")
          .evaluate((el) => el.scrollWidth <= el.clientWidth),
      );
    };
    assert.equal(await page.inputValue("#course-delay"), "1");
    await click("课程目录");
    await checkColumns(3);
    await page.screenshot({ path: "artifacts/teaching-catalog-desktop.png" });
    await click("关闭课程目录");
    for (let i = 0; i < 4; i++) await click("下一步");
    assert.match(await page.innerText("#guide-text"), /提子/);
    await page.locator('[aria-label^="C4 空"]').waitFor();
    await click("上一步");
    await page.locator('[aria-label^="C4 白"]').waitFor();
    await click("下一步");
    await click("下一步");
    await click("换图练习");
    assert.equal(await page.locator("[data-figure]").count(), 0);
    await click("回看演示");
    await click("直接练习");
    await stone("D6");
    assert.match(await page.innerText("#feedback"), /E6/);
    await page.locator('[aria-label="D6 黑棋"][data-figure="1"]').waitFor();
    await page.locator('[aria-label="E6 空点"][data-figure="□"]').waitFor();
    await click("暂停演示");
    await click("下一步");
    await page.locator('[aria-label="E6 白棋"][data-figure="2"]').waitFor();
    assert.match(await page.innerText("#feedback"), /2 口气/);
    await click("上一步");
    await page.locator('[aria-label="E6 空点"][data-figure="□"]').waitFor();
    await click("再试一次");
    await page.setViewportSize({ width: 390, height: 844 });
    await stone("A9");
    await page.locator('[aria-label="E6 白棋"][data-figure="2"]').waitFor();
    await page.screenshot({
      path: "artifacts/teaching-reply-mobile.png",
      fullPage: true,
    });
    await page
      .locator('#feedback[data-state="ready"]')
      .waitFor({ state: "attached" });
    assert.equal(await page.locator("[data-figure]").count(), 0);
    assert.equal(await page.getAttribute("#board", "data-stone-count"), "4");
    assert.equal(await page.inputValue("#course-jump"), "0");
    await page.setViewportSize({ width: 1300, height: 900 });
    await stone("D6");
    await click("再试一次");
    await click("给点提示");
    await click("看答案");
    await page.locator('.suggested[aria-label^="E6 "]').waitFor();
    await page.setViewportSize({ width: 390, height: 844 });
    await stone("E6");
    assert.match(await page.innerText("#feedback"), /提子/);
    await click("暂停演示");
    await page.locator('[aria-label="E5 空点"][data-figure="×"]').waitFor();
    await click("下一步");
    await page.locator('[aria-label="G7 白棋"][data-figure="2"]').waitFor();
    await page.screenshot({
      path: "artifacts/teaching-success-mobile.png",
      fullPage: true,
    });
    await click("上一步");
    await click("继续演示");
    await page
      .locator('[aria-label="C7 黑棋"][data-figure="3"]')
      .waitFor({ timeout: 10000 });
    assert.equal(await page.inputValue("#course-jump"), "0");
    assert.equal(await page.isVisible("#course-pause"), false);
    await page.waitForFunction(
      () => document.querySelector("#course-jump").value === "1",
      null,
      { timeout: 9500 },
    );
    await page.selectOption("#course-delay", "0");
    await stone("A2");
    await click("下一题");
    await stone("J8");
    await click("下一课");
    await click("直接练习");
    await click("8 口");
    assert.equal(await page.locator('[data-tone="green"]').count(), 7);
    await click("再试一次");
    await click("7 口");
    await click("回到原局");
    assert.equal(await saved(), before);
    assert.equal(await page.getAttribute("#board", "data-stone-count"), "1");
    await click("名局回响");
    await click("下一手");
    await click("猜下一手");
    await click("看实战");
    await click("回到原局");
    assert.match(await page.innerText("#review-count"), /第 1 /);
    await click("学围棋");
    await lesson(18);
    await click("直接练习");
    await stone("K8");
    await click("下一题");
    await stone("J9");
    assert.match(await page.innerText("#feedback"), /J8/);
    await click("再试一次");
    await stone("K7");
    assert.match(await page.innerText("#feedback"), /四气/);
    await page.setViewportSize({ width: 390, height: 844 });
    await click("课程目录");
    await checkColumns(2);
    await page.locator("#lessons").evaluate((el) => (el.scrollTop = 0));
    await page.screenshot({ path: "artifacts/teaching-catalog-mobile.png" });
    await click("专项练习");
    await page.fill("#course-search", "双打吃");
    await page.locator("#lessons button").filter({ hasText: "双打吃" }).click();
    assert.match(await page.innerText("#question"), /双打吃/);
    await lesson(39);
    await page.screenshot({
      path: "artifacts/teaching-basics-mobile.png",
      fullPage: true,
    });
    await click("标记");
    await click("绿");
    await click("ABC");
    await stone("B2");
    await stone("D3");
    assert.equal(await page.locator('[data-drawn="A"]').count(), 1);
    assert.equal(await page.locator('[data-drawn="B"]').count(), 1);
    await click("□");
    await stone("F6");
    await page.screenshot({
      path: "artifacts/teaching-marks-mobile.png",
      fullPage: true,
    });
    assert.equal(await page.locator("[data-drawn]").count(), 3);
    assert.equal(await page.getAttribute("#board", "data-stone-count"), "0");
    await click("清空标记");
    await click("完成");
    const nextButton = page.locator("#course-actions .gold");
    const firstRect = await nextButton.boundingBox();
    await click("下一步");
    const secondRect = await nextButton.boundingBox();
    assert.equal(firstRect.x, secondRect.x);
    assert.ok(secondRect.y + secondRect.height < 844);
    assert.equal(await page.locator("[data-drawn]").count(), 0);
    await click("直接练习");
    await stone("E5");
    await click("下一题");
    assert.match(await page.innerText("#question"), /横向/);
    await lesson(30);
    await click("直接练习");
    await stone("F17");
    await click("下一题");
    await page.screenshot({
      path: "artifacts/teaching-mobile.png",
      fullPage: true,
    });
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    await click("局部放大");
    assert.ok(
      await page
        .locator(".board-wrap")
        .evaluate((e) => e.scrollWidth > e.clientWidth * 1.8),
    );
    await click("全盘");
    await stone("D6");
    await click("连续摆谱");
    for (const key of "E5 C7 C5 E7 E3 G6 F6 G7 F7 F8 G8 H8 E8 G9 D7 D8 E6 E9 G5 C6".split(
      " ",
    )) {
      await stone(key);
      await click("下一题");
    }
    await click("黑胜 9.5 目");
    await click("查看学习记录");
    await page.locator('[data-lesson="6"]').click();
    await click("直接练习");
    await click("整局挑战");
    await stone("E5");
    await page.waitForFunction(
      () => document.querySelector("#board").dataset.stoneCount === "2",
    );
    await page.reload();
    await page.locator(".intersection").first().waitFor();
    await click("学围棋");
    assert.equal(await page.getAttribute("#board", "data-stone-count"), "2");
    await click("同屏双人");
    await click("停一手");
    await click("停一手");
    await click("收官");
    await click("回到终局");
    await click("继续对弈");
    await click("回到原局");
    assert.equal(await saved(), before);
    await click("学围棋");
    await lesson(1);
    await page.selectOption("#course-jump", "1");
    await page.selectOption("#course-delay", "3");
    await stone("A2");
    await page.locator("#course-pause").click({ timeout: 18000 });
    await page.waitForTimeout(3200);
    assert.equal(await page.inputValue("#course-jump"), "1");
    await click("下一题");
    await stone("J8");
    await page.waitForFunction(
      () =>
        document.querySelector("#course-title").textContent.startsWith("03"),
      null,
      { timeout: 20000 },
    );
    await page.selectOption("#course-jump", "0");
    await click("7 口");
    await page.reload();
    await page.locator(".intersection").first().waitFor();
    await click("学围棋");
    assert.equal(await page.inputValue("#course-delay"), "3");
    assert.equal(await page.inputValue("#course-jump"), "0");
    assert.match(await page.innerText("#course-step"), /答对/);
    await click("下一题");
    await page.selectOption("#course-delay", "0");
    await stone("A2");
    assert.equal(await page.isVisible("#course-pause"), false);
    await page.evaluate(() =>
      localStorage.setItem(
        "yiyigo-teaching-v1",
        JSON.stringify({
          current: 8,
          steps: { 8: 2, 11: 3 },
          results: { 8.2: "guided", 11.3: "solo", 30.5: "solo" },
          matches: { 6: [1, 2] },
          delay: 3,
        }),
      ),
    );
    await page.reload();
    await page.locator(".intersection").first().waitFor();
    await click("学围棋");
    assert.match(await page.innerText("#question"), /刀五/);
    const migrated = await page.evaluate(() =>
      JSON.parse(localStorage.getItem("yiyigo-teaching-v1")),
    );
    assert.equal(migrated.results["33.1"], "guided");
    assert.equal(migrated.results["35.2"], "solo");
    assert.equal(migrated.results["38.1"], "solo");
    assert.deepEqual(migrated.matches[6], [1, 2]);
    assert.deepEqual(errors, []);
  },
);

test(
  "Every course can be solved with the board and its visible actions",
  { timeout: 180000 },
  async (t) => {
    const server = await createServer({
      server: { host: "127.0.0.1", port: 0 },
      logLevel: "error",
    });
    await server.listen();
    t.after(() => server.close());
    const browser = await chromium.launch({
      args: ["--enable-unsafe-swiftshader"],
    });
    t.after(() => browser.close());
    const page = await browser.newPage({ reducedMotion: "reduce" });
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    page.setDefaultTimeout(5000);
    await page.goto(
      "http://127.0.0.1:" + server.httpServer.address().port + "/",
    );
    await page.locator(".intersection").first().waitFor();
    await page.click("#learn-tab");
    const { guides } = await server.ssrLoadModule("/src/lessons/guides.ts");
    const { course } = await server.ssrLoadModule("/src/lessons/course.ts");
    for (const lesson of course) {
      await page.click("#catalog");
      await page.click('[data-lesson="' + lesson.id + '"]');
      assert.ok(await page.isVisible("#guide-text"), lesson.title);
      for (const frame of guides[lesson.id].steps) {
        assert.equal(await page.innerText("#guide-text"), frame.text);
        await page.locator("#course-actions .gold").click();
      }
      assert.equal(await page.locator("[data-figure]").count(), 0);
      assert.ok(await page.isHidden("#guide-text"));
      await page.selectOption("#course-delay", "0");
      for (const [j, p] of lesson.problems.entries()) {
        const key = Object.keys(p.answers)[0];
        const actual = await page.innerText("#question");
        assert.equal(actual, p.ask);
        if (p.choices || key === "pass")
          await page
            .getByRole("button", {
              name: key === "pass" ? "停一手" : key,
              exact: true,
            })
            .click();
        else
          await page
            .locator('.intersection[aria-label^="' + key + ' "]')
            .click();
        assert.equal(
          await page.getAttribute("#feedback", "data-state"),
          "success",
          p.ask,
        );
        if (j + 1 < lesson.problems.length)
          await page
            .getByRole("button", { name: "下一题", exact: true })
            .click();
      }
      if (lesson.match) {
        await page
          .getByRole("button", { name: "开始整局挑战", exact: true })
          .click();
        assert.equal(
          await page.locator(".intersection").count(),
          lesson.n ** 2,
        );
        await page.getByRole("button", { name: "同屏双人" }).click();
        for (const key of [
          "A1",
          "ABCDEFGHJKLMNOPQRST"[lesson.n - 1] + lesson.n,
        ])
          await page
            .locator('.intersection[aria-label^="' + key + ' "]')
            .click();
        await page.getByRole("button", { name: "停一手" }).click();
        await page.getByRole("button", { name: "停一手" }).click();
        assert.equal(
          await page.getByRole("button", { name: "确认数完" }).count(),
          0,
        );
        await page.getByRole("button", { name: "继续对弈" }).click();
        // Seal two territories and fill the central column in alternating order.
        await page.evaluate((n) => {
          const cols = "ABCDEFGHJKLMNOPQRST",
            mid = (n - 1) / 2;
          function place(c, y) {
            document
              .querySelector(
                '.intersection[aria-label^="' + cols[c] + y + ' "]',
              )
              .click();
          }
          for (let y = 1; y <= n; y++) {
            place(mid - 1, y);
            place(mid + 1, y);
          }
          for (let y = 1; y <= n; y++) place(mid, y);
        }, lesson.n);
        await page.getByRole("button", { name: "停一手" }).click();
        await page.getByRole("button", { name: "停一手" }).click();
        await page.getByRole("button", { name: "确认数完" }).click();
      }
    }
    assert.deepEqual(errors, []);
    assert.equal(
      await page.innerText("#course-progress"),
      course.length + " / " + course.length + " 课",
    );
  },
);
