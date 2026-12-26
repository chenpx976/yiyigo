import { choose } from "./menu.mjs";
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { createServer } from 'vite';

test('replay bursts preserve the final board and reuse hit targets', { timeout: 120_000 }, async t => {
  const baseline = process.env.YIYIGO_INTERACTION_BASELINE === '1';
  const server = await createServer({ server: { host: '127.0.0.1', port: 0 }, logLevel: 'error' });
  t.after(() => server.close());
  await server.listen();
  const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 1280, height: 960 }, reducedMotion: 'reduce' });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.addInitScript(() => {
    const request = window.requestAnimationFrame.bind(window);
    const cancel = window.cancelAnimationFrame.bind(window);
    const queued = new Map();
    let id = -1;
    window.holdReplayFrame = false;
    window.requestAnimationFrame = callback => {
      if (!window.holdReplayFrame) return request(callback);
      queued.set(id, callback);
      return id--;
    };
    window.cancelAnimationFrame = frame => queued.delete(frame) || cancel(frame);
    window.releaseReplayFrame = () => {
      window.holdReplayFrame = false;
      const callbacks = [...queued.values()];
      queued.clear();
      callbacks.forEach(callback => callback(performance.now()));
    };
  });
  await page.goto(`http://127.0.0.1:${server.httpServer.address().port}`);
  await page.waitForSelector('#board[data-stone-count]');
  await page.click('#review-tab');
  await page.waitForFunction(() => Number(document.querySelector('#timeline').max) > 150);
  const seek = async value => {
    await page.locator('#timeline').evaluate((el, value) => {
      el.value = String(value);
      el.dispatchEvent(new Event('input', { bubbles: true }));
    }, value);
    await page.waitForFunction(value => document.querySelector('#review-count').textContent.startsWith(`第 ${value} /`), value);
  };
  const labels = () => page.locator('.intersection').evaluateAll(nodes => nodes.map(node => node.getAttribute('aria-label')));
  await seek(150);
  const expected = await labels();
  const samples = [];
  for (let run = 0; run < 5; run++) {
    await seek(140);
    const previous = await labels();
    const changedPoints = previous.filter((label, index) => label !== expected[index]).length;
    samples.push(await page.evaluate(async () => {
      const board = document.querySelector('#board');
      const timeline = document.querySelector('#timeline');
      const before = Number(board.dataset.draws);
      const mutations = [];
      const observer = new MutationObserver(records => mutations.push(...records));
      observer.observe(board.querySelector('.board-hits'), { attributes: true, subtree: true });
      for (let value = 145; value <= 150; value++) {
        timeline.value = String(value);
        timeline.dispatchEvent(new Event('input', { bubbles: true }));
      }
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      mutations.push(...observer.takeRecords());
      observer.disconnect();
      return {
        draws: Number(board.dataset.draws) - before,
        styles: mutations.filter(record => record.attributeName === 'style').length,
        labels: mutations.filter(record => record.attributeName === 'aria-label').length,
        tabStops: mutations.filter(record => record.attributeName === 'tabindex').length,
      };
    }));
    assert.deepEqual(await labels(), expected);
    if (!baseline) assert.equal(samples.at(-1).labels, changedPoints);
  }
  await writeFile(`artifacts/interaction-${baseline ? 'before' : 'after'}.json`, JSON.stringify({ samples, errors, backend: 'SwiftShader', motion: 'reduce', input: 'six synchronous input events, 19x19 record, move 140 to 150' }, null, 2));
  if (!baseline) {
    for (const sample of samples) {
      assert.equal(sample.draws, 1);
      assert.equal(sample.styles, 0);
      assert.equal(sample.tabStops, 0);
    }
    assert.match(await page.locator('#timeline').getAttribute('aria-valuetext'), /^第 150 \/ \d+ 手$/);
    await choose(page, "playback-mode", "replay");
    for (const [button, expectedMove] of [['prev', 9], ['next', 11], ['auto', 10]]) {
      await page.evaluate(button => {
        const timeline = document.querySelector('#timeline');
        timeline.value = '10';
        timeline.dispatchEvent(new Event('input', { bubbles: true }));
        document.getElementById(button).click();
      }, button);
      assert.match(await page.locator('#review-count').textContent(), new RegExp(`^第 ${expectedMove} /`));
      if (button === 'auto') await page.click('#auto');
    }
    await page.evaluate(() => {
      const timeline = document.querySelector('#timeline');
      timeline.value = '10';
      timeline.dispatchEvent(new Event('input', { bubbles: true }));
      document.querySelector('#play-tab').click();
    });
    await page.waitForFunction(() => document.querySelector('#board').dataset.stoneCount === '0');
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    assert.equal(await page.locator('#board').getAttribute('data-stone-count'), '0');
    assert.equal(await page.locator('#timeline').getAttribute('aria-valuetext'), null);
    const points = page.locator('.intersection');
    await points.nth(40).focus();
    for (const [key, index] of [['Home', 36], ['End', 44], ['Control+Home', 0], ['Control+End', 80], ['ArrowRight', 80]]) {
      await page.keyboard.press(key);
      assert.equal(await points.nth(index).evaluate(el => el === document.activeElement), true);
      assert.equal(await page.locator('.intersection[tabindex="0"]').count(), 1);
    }
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => document.querySelector('#board').dataset.stoneCount === '1');
    await page.click('#undo');
    await page.waitForFunction(() => document.querySelector('#board').dataset.stoneCount === '0');
    await page.click('#review-tab');
    await page.waitForFunction(() => Number(document.querySelector('#timeline').max) > 150);
    await seek(150);
    assert.deepEqual(await labels(), expected);
    await page.mouse.move(0, 0);
    await page.screenshot({ path: 'artifacts/interaction-desktop.png', fullPage: true });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.screenshot({ path: 'artifacts/interaction-mobile.png', fullPage: true });
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    let receive;
    const incoming = new Promise(resolve => { receive = resolve; });
    await page.route('**/games/*.sgf', route => receive(route));
    await choose(page,"games",'1');
    const route = await incoming;
    await page.evaluate(() => {
      window.holdReplayFrame = true;
      const timeline = document.querySelector('#timeline');
      timeline.value = '10';
      timeline.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await route.fulfill({ contentType: 'application/x-go-sgf', body: '(;GM[1]FF[4]SZ[9];B[aa];W[bb])' });
    await page.waitForFunction(() => document.querySelector('#timeline').max === '2', null, { polling: 20 });
    await page.evaluate(() => window.releaseReplayFrame());
    assert.equal(await page.locator('#review-count').textContent(), '第 0 / 2 手');
    assert.equal(await page.locator('#board').getAttribute('data-stone-count'), '0');
  }
  assert.deepEqual(errors, []);
});
