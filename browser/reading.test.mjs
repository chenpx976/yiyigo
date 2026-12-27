import { test } from "node:test";
import assert from "node:assert/strict";
import { preview } from "vite";
import { chromium, webkit } from "playwright";

test("touch coaching distinguishes ladders, breakers and invaded eyes", async (t) => {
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
  const url = "http://127.0.0.1:" + server.httpServer.address().port + "/yi/";
  await p.goto(url);
  async function select(sgf, i) {
    await p.evaluate(
      (sgf) =>
        localStorage.setItem(
          "yiyigo-v1",
          JSON.stringify({ sgf, opponent: "human" }),
        ),
      sgf,
    );
    await p.reload();
    await p.waitForSelector("#board[data-renderer]");
    await p.locator(".intersection").nth(i).tap();
    await p.waitForSelector("#coach-note:visible");
  }
  const save = async (name) => {
    await p.waitForTimeout(350);
    const size = await p.evaluate(() => [
      document.documentElement.scrollWidth,
      document.documentElement.scrollHeight,
    ]);
    const { width, height } = p.viewportSize();
    assert.ok(size[0] <= width + 1 && size[1] <= height + 1);
    await p.screenshot({ path: "artifacts/reading-" + name + ".png" });
  };
  await select("(;SZ[19]AB[cb][bc][bd]AW[cc]PL[B])", 40);
  assert.match(await p.innerText("#coach-note"), /征子.*D17/);
  await save("ladder");
  await select("(;SZ[19]AB[cb][bc][bd]AW[cc][hh]PL[B])", 40);
  assert.doesNotMatch(await p.innerText("#coach-note"), /有征子机会/);
  await p.setViewportSize({ width: 1180, height: 820 });
  await select(
    "(;SZ[9]AB[ba][ca][fa][ab][bb][cb][db][eb][fb]AW[da][ii]PL[B])",
    3,
  );
  if (
    (await p.isVisible("#coach-ask")) &&
    (await p.getAttribute("#coach-ask", "aria-expanded")) === "false"
  )
    await p.tap("#coach-ask");
  await p.fill("#coach-query", "D9 能活吗");
  await p.press("#coach-query", "Enter");
  await p.waitForSelector('#coach-note:text("对方已活")');
  await save("benson");
});
