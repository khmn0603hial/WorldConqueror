import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const browser = await chromium.launch({
  executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  headless: true,
});
const page = await browser.newPage({ viewport: { width: 1600, height: 1000 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.addInitScript(() => {
  window.__sounds = 0;
  const Original = window.AudioContext;
  if (Original) {
    window.AudioContext = class extends Original {
      createOscillator() {
        window.__sounds++;
        return super.createOscillator();
      }
    };
  }
});
const base = process.env.TEST_URL ?? 'http://127.0.0.1:1930';
try {
  await page.goto(base);
  await page.locator('#start-country').click();
  assert.equal(await page.locator('.right-panel').count(), 0);
  assert.ok(await page.locator('#dossier').isHidden());
  assert.ok(!(await page.locator('#app').textContent()).includes('NATION DOSSIER'));
  await page.locator('#territory-finder summary').click();
  await page.locator('#territory-search').fill('베를린');
  await page.locator('#finder-results [data-city=berlin]').click();
  assert.ok(await page.locator('#dossier').isVisible());
  const rail = await page.locator('#open-construction').boundingBox();
  assert.ok(rail.x < 65);
  await page.locator('#open-construction').click();
  for (const type of ['CIVILIAN_COMPLEX', 'MILITARY_ARSENAL']) {
    await page.locator(`[data-build=${type}]`).click();
    await page.locator('[data-place-here]').click();
  }
  assert.equal(await page.locator('#construction-inspector .factory-slot.reserved').count(), 2);
  const reserved = Number(
    await page
      .locator('#construction-inspector [data-pie-category=reserved]')
      .getAttribute('data-percent'),
  );
  assert.equal(reserved, 20);
  for (let i = 0; i < 18; i++) await page.locator('#tick-once').click();
  const sums = await page
    .locator('#construction-inspector [data-pie-category]')
    .evaluateAll((nodes) => nodes.reduce((n, e) => n + Number(e.dataset.percent), 0));
  assert.equal(sums, 100);
  assert.equal(
    await page.locator('#construction-inspector [data-pie-category=SUPPLY_DEPOT]').count(),
    0,
  );
  assert.equal(
    await page
      .locator('#construction-inspector [data-pie-category=CIVILIAN_COMPLEX]')
      .getAttribute('data-percent'),
    '10',
  );
  assert.ok(
    await page
      .locator('#construction-inspector .pie-small-legend [aria-label="민수 공업단지 1"]')
      .isVisible(),
  );
  await page.locator('[data-build=SUPPLY_DEPOT]').click();
  await page.locator('[data-place-here]').click();
  assert.equal(await page.locator('#construction-inspector [data-pie-category=reserved]').count(), 0);
  for (let i = 0; i < 10; i++) await page.locator('#tick-once').click();
  await page.waitForFunction(
    () => JSON.parse(document.querySelector('#construction-map').dataset.hubs ?? '[]').length > 0,
  );
  const before = JSON.parse(await page.locator('#construction-map').getAttribute('data-hubs'));
  assert.equal(before[0].pending, false);
  await page.locator('#world-map').click({ position: { x: 900, y: 400 }, button: 'right' });
  assert.ok(await page.locator('#construction-panel').isVisible());
  await page.waitForTimeout(100);
  assert.ok(await page.locator('#construction-map').isVisible());
  assert.ok(JSON.parse(await page.locator('#construction-map').getAttribute('data-hubs')).length > 0);
  assert.ok(await page.evaluate(() => window.__sounds >= 6));
  await page.locator('#open-construction').click();
  await page.locator('[data-build=CIVILIAN_COMPLEX]').hover();
  await page.waitForTimeout(250);
  assert.ok(await page.locator('#icon-hint svg').isVisible());
  await page.mouse.move(700, 300);
  fs.mkdirSync('test-results', { recursive: true });
  await page.screenshot({ path: 'test-results/12-left-binder.png' });
  await page.locator('#construction-inspector .factory-slot.occupied .demolish-x').first().click();
  assert.equal(await page.locator('#construction-inspector .factory-slot.occupied').count(), 2);
  assert.equal(await page.locator('[data-operation=demolish]').count(), 1);
  for (let i = 0; i < 5; i++) await page.locator('#tick-once').click();
  assert.equal(await page.locator('#construction-inspector .factory-slot.occupied').count(), 1);
  await page.locator('[data-build=CIVILIAN_COMPLEX]').click({ modifiers: ['Shift'] });
  assert.equal(await page.locator('[data-job]').count(), 4);
  while (await page.locator('[data-job]').count())
    await page.locator('[data-queue-cancel]').first().click();
  await page.locator('[data-quick-build=FORTIFICATIONS]').click({ modifiers: ['Shift'] });
  assert.equal(await page.locator('[data-job]').count(), 5);
  for (let i = 0; i < 22; i++) await page.locator('#tick-once').click();
  await page.locator('[aria-label="지상 요새선 철거"]').click();
  for (let i = 0; i < 5; i++) await page.locator('#tick-once').click();
  assert.match(await page.locator('[data-quick-build=FORTIFICATIONS]').innerText(), /4/);
  await page.locator('.hub-cell .demolish-x').click();
  for (let i = 0; i < 5; i++) await page.locator('#tick-once').click();
  await page.waitForFunction(
    () => JSON.parse(document.querySelector('#construction-map').dataset.hubs ?? '[]').length === 0,
  );
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(300);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await page.screenshot({ path: 'test-results/13-left-binder-mobile.png', fullPage: true });
  await page.evaluate(() => {
    document.querySelector('#territory-finder').open = false;
  });
  const beforeZoom = JSON.parse(await page.locator('#world-map').getAttribute('data-camera')).k;
  await page.locator('#world-map').dblclick({ position: { x: 200, y: 200 } });
  await page.waitForTimeout(100);
  assert.equal(JSON.parse(await page.locator('#world-map').getAttribute('data-camera')).k, beforeZoom);
  assert.deepEqual(errors, []);
  console.log(
    'PASS: left-only binder, independent construction rail, bottom-right finder, no nation dossier, proportional pie, small/zero legend, orange reservations, separate hub, sound, icon hints, mobile.',
  );
} finally {
  await browser.close();
}
