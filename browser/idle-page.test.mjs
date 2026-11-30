import { test } from 'node:test';
import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { createServer, preview } from 'vite';

import { idleProbe } from './idle-probe.mjs';

test('full production page quiesces on empty, dense, focused and resumed boards', { timeout: 900_000 }, async t => {
  const seconds = Number(process.env.YIYIGO_IDLE_SECONDS || 60);
  assert.ok(seconds >= 1 && seconds <= 600);
  const built=process.env.YIYIGO_IDLE_PREVIEW==='1';
  const server = built ? await preview({preview:{host:'127.0.0.1',port:0,strictPort:true},logLevel:'error'}) : await createServer({ server: { host: '127.0.0.1', port: 0, strictPort: true }, logLevel: 'error' });
  if(!built)await server.listen(); t.after(() => built ? new Promise(resolve=>server.httpServer.close(resolve)) : server.close());
  const browser = await chromium.launch({ headless: true, args: process.env.YIYIGO_BENCH_GPU === 'metal' ? ['--use-angle=metal'] : ['--enable-unsafe-swiftshader'] });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 1280, height: 960 }, reducedMotion: 'no-preference' });
  const errors = []; page.on('pageerror', e => errors.push(e.message));
  await page.addInitScript(idleProbe);
  await page.goto(`http://127.0.0.1:${server.httpServer.address().port}`);
  await page.waitForSelector('#board[data-renderer]');
  const cdp = await page.context().newCDPSession(page); await cdp.send('Performance.enable');
  const report = { built, date: new Date().toISOString(), seconds, backend: process.env.YIYIGO_BENCH_GPU || 'software', samples: [] };
  async function sample(name, duration = seconds) {
    await new Promise(r => setTimeout(r, 4500));
    const before = await page.evaluate(() => window.idleSnapshot());
    const metricsBefore = await cdp.send('Performance.getMetrics');
    await new Promise(r => setTimeout(r, duration * 1000));
    const after = await page.evaluate(() => window.idleSnapshot());
    const metricsAfter = await cdp.send('Performance.getMetrics');
    report.samples.push({ name, duration, before, after, metricsBefore, metricsAfter });
    // Persist even a failing run, rather than losing evidence at the assertion.
    await writeFile(`artifacts/idle-page-${process.env.YIYIGO_IDLE_LABEL || 'baseline'}.json`, JSON.stringify(report, null, 2));
    for (const key of ['raf','draw','upload']) assert.equal(after[key], before[key], `${name}: continuing ${key}`);
    assert.equal(after.pending, 0, `${name}: pending RAF`);
    assert.equal(after.animations, 0, `${name}: active DOM animation`);
  }
  await sample('empty');
  await page.click('#review-tab');
  await page.waitForFunction(() => Number(document.querySelector('#timeline').max) > 150);
  await page.locator('#timeline').evaluate(el => { el.value = '150'; el.dispatchEvent(new Event('input', { bubbles: true })); });
  await page.mouse.move(1, 1);
  await sample('dense');
  await page.locator('#board .intersection').nth(180).hover();
  await sample('pointer-resting');
  // Exercise offscreen pause/return on the real page, not a renderer-only fixture.
  await page.locator('#board').evaluate(el => el.style.marginTop = '2000px');
  await sample('offscreen', 5);
  await page.locator('#board').evaluate(el => el.style.marginTop = '');
  await page.mouse.move(1, 1);
  await sample('returned', 5);
  if (process.env.YIYIGO_IDLE_SOAK === '1') await sample('ten-minute-soak', 600);
  assert.deepEqual(errors, []);
});
