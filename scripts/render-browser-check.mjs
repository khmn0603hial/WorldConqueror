import { chromium } from 'playwright';
import assert from 'node:assert/strict';

const browser = await chromium.launch({
  executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  headless: true,
});
const errors = [];
const base = process.env.TEST_URL ?? 'http://127.0.0.1:1930';
try {
  for (const fallback of [false, true]) {
    const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
    page.on('pageerror', error => errors.push(error.message));
    if (fallback) await page.addInitScript(() => { window.Worker = undefined; });
    await page.goto(base);
    await page.locator('#start-country').click();
    // Change the requested layer before preceding worker tiles finish.
    await page.evaluate(() => {
      for (let i = 0; i < 8; i++) {
        document.querySelector('#zoom-in').click();
        document.querySelector(`[data-lens=${i % 2 ? 'provinces' : 'cores'}]`).click();
      }
      document.querySelector('#world-fit').click();
      document.querySelector('[data-lens=political]').click();
    });
    await page.waitForFunction(() => document.querySelector('.map-surface')?.dataset.ready === 'true');
    assert.equal(await page.locator('.map-surface').getAttribute('data-renderer'), fallback ? 'fallback' : 'worker');
    assert.equal(await page.locator('.map-tile-layer').count(), 1);
    assert.ok(await page.locator('.map-tile').count() <= 48);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.locator('#world-fit').click();
    await page.waitForFunction(() => document.querySelector('.map-surface')?.dataset.ready === 'true');
    assert.equal(await page.locator('.map-tile-layer').count(), 1);
    await page.close();
  }
  assert.deepEqual(errors, []);
  console.log('PASS: rapid zoom/lens changes, stale layer disposal, resize, bounded tiles, worker and fallback.');
} finally {
  await browser.close();
}
