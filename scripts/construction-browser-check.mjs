import { chromium } from 'playwright';
import fs from 'node:fs';
import assert from 'node:assert/strict';

const browser = await chromium.launch({
  executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  headless: true,
});
const page = await browser.newPage({ viewport: { width: 1600, height: 1000 } });
const errors = [];
page.on('pageerror', (error) => errors.push(error.message));
page.on('console', (message) => {
  if (message.type() === 'error') errors.push(message.text());
});
const base = process.env.TEST_URL ?? 'http://127.0.0.1:1930';
fs.mkdirSync('test-results', { recursive: true });
const readSave = async () => {
  await page.waitForTimeout(500);
  return page.evaluate(() =>
    JSON.parse(
      localStorage.getItem(
        Object.keys(localStorage).find((k) => k.startsWith('iron-and-ink:construction:')),
      ),
    ),
  );
};
const tick = async (count = 1) => {
  for (let i = 0; i < count; i++) await page.locator('#tick-once').click();
};
const enqueueHere = () => page.locator('[data-place-here]').click();
try {
  await page.goto(base);
  await page.locator('#start-country').click();
  await page.locator('[data-tab=cities]').click();
  await page.locator('#territory-list [data-city=berlin]').click();
  const provinceId = await page.locator('[data-damage]').getAttribute('data-damage');
  assert.match(await page.locator('.slot-summary').innerText(), /0 \/ 6/);
  await page.locator('[data-tab=construction]').click();
  assert.equal(await page.locator('[data-build]').count(), 12);
  await page.locator('[data-build=CIVILIAN_COMPLEX]').click();
  // Blueprint placement goes through the actual map hit test.
  const box = await page.locator('#world-map').boundingBox();
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  assert.equal(await page.locator('[data-job]').count(), 1);
  assert.equal(await page.locator('[data-build=CIVILIAN_COMPLEX]').getAttribute('aria-pressed'), 'true');
  await tick(6);
  assert.equal(await page.locator('[data-job]').count(), 0);
  assert.match(await page.locator('#construction-summary').textContent(), /25 IC/);
  assert.equal(await page.locator('.factory-slot.occupied').count(), 1);
  for (let i = 0; i < 5; i++) await enqueueHere();
  assert.ok(await page.locator('[data-place-here]').isDisabled());
  for (let i = 0; i < 60 && (await page.locator('[data-job]').count()); i++) await tick();
  assert.equal(await page.locator('.factory-slot.occupied').count(), 6);
  const before = await readSave();
  await page.locator('[data-damage]').click();
  assert.equal(await page.locator('.factory-slot.occupied').count(), 4);
  const damaged = await readSave();
  assert.equal(damaged.provinces[provinceId].infrastructure, 2);
  assert.deepEqual(
    damaged.provinces[provinceId].factorySlots.map((f) => f.id),
    before.provinces[provinceId].factorySlots.slice(0, 4).map((f) => f.id),
  );
  assert.equal(damaged.nations.GER.steel, 80);
  assert.ok(damaged.nations.GER.unemployment > before.nations.GER.unemployment);
  assert.match(await page.locator('#news-ticker').innerText(), /강제 철거/);
  await page.locator('[data-build=NAVAL_PORT]').click();
  assert.ok(await page.locator('[data-place-here]').isDisabled());
  assert.match(
    await page.locator('.province-industry .construction-warning').first().innerText(),
    /해안/,
  );
  await page.locator('[data-build=HEAVY_SMELTER]').click();
  assert.ok(await page.locator('[data-place-here]').isDisabled());
  await page.locator('[data-build=FORTIFICATIONS]').click();
  await enqueueHere();
  await page.locator('[data-build=FLAK_BATTERY]').click();
  await enqueueHere();
  await page.locator('[data-queue-up]').last().click();
  assert.match(await page.locator('[data-job]').first().innerText(), /대공포/);
  await tick();
  await page.locator('[data-queue-cancel]').first().click();
  assert.ok((await readSave()).nations.GER.creditIC > 0);
  // A construction tick must not invalidate or rasterize the static map.
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => document.querySelector('.map-surface')?.dataset.ready === 'true');
  await page.waitForTimeout(1500);
  const frame = await page.locator('.map-surface').getAttribute('data-frame');
  await page.locator('#toggle-clock').click();
  await page.waitForTimeout(2200);
  await page.locator('#toggle-clock').click();
  assert.equal(await page.locator('.map-surface').getAttribute('data-frame'), frame);
  const saved = await readSave();
  await page.screenshot({ path: 'test-results/07-construction-desktop.png' });
  await page.reload();
  await page.locator('#resume').click();
  await page.locator('[data-tab=construction]').click();
  assert.match(await page.locator('#toggle-clock').innerText(), /재생/);
  assert.deepEqual((await readSave()).provinces, saved.provinces);
  await page.locator('[data-tab=cities]').click();
  await page.locator('#territory-list [data-city=berlin]').click();
  await page.locator('[data-tab=construction]').click();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(700);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  assert.ok(await page.locator('[data-build=CIVILIAN_COMPLEX]').isVisible());
  await page.screenshot({ path: 'test-results/08-construction-mobile.png', fullPage: true });
  assert.deepEqual(errors, []);
  console.log(
    JSON.stringify({
      success: true,
      provinceId,
      checks: [
        'map placement',
        '12 buildings',
        'IC growth',
        'slots',
        'demolition',
        'salvage',
        'unemployment',
        'coast/deposits',
        'reorder/refund',
        'no map redraw per tick',
        'save/resume',
        'mobile',
      ],
      errors,
    }),
  );
} finally {
  await browser.close();
}
