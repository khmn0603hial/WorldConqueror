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
try {
  await page.goto(process.env.TEST_URL ?? 'http://127.0.0.1:1930');
  await page.locator('#start-country').click();
  await page.locator('[data-tab=cities]').click();
  await page.locator('#territory-list [data-city=berlin]').click();
  const id = await page.locator('[data-damage]').getAttribute('data-damage');
  const world = await page.evaluate(
    async () => await (await fetch(new URL('world.json', location.href))).json(),
  );
  await page.locator('#open-construction').click();
  assert.equal(await page.locator('.round-blueprint').count(), 12);
  assert.equal(await page.locator('.round-building-icon svg').count(), 12);
  await page.waitForFunction(
    () => Number(document.querySelector('#construction-map').dataset.markers) > 0,
  );
  for (const type of ['CIVILIAN_COMPLEX', 'MILITARY_ARSENAL']) {
    await page.locator(`[data-build=${type}]`).click();
    await page.locator('[data-place-here]').click();
  }
  await page.locator('[data-queue-down]').first().click();
  assert.match(await page.locator('[data-job]').first().innerText(), /군수/);
  assert.equal(await page.locator('[role=progressbar]').count(), 2);
  for (let i = 0; i < 20; i++) await page.locator('#tick-once').click();
  assert.equal(await page.locator('.factory-slot.occupied').count(), 2);
  await page.locator('[data-build=FORTIFICATIONS]').click();
  await page.locator('[data-place-here]').click();
  const c = JSON.parse(await page.locator('#world-map').getAttribute('data-camera'));
  const p = world.provinces.find((p) => p.id === id),
    box = await page.locator('#world-map').boundingBox();
  const x = box.x + (p.center[0] + 180) * c.k + c.tx,
    y = box.y + (90 - p.center[1]) * c.k + c.ty;
  await page.mouse.move(x, y);
  await page.waitForTimeout(200);
  assert.ok(await page.locator('.industry-wheel').isVisible());
  assert.match(await page.locator('.industry-wheel').innerText(), /민간\s*1\/10/);
  assert.match(await page.locator('.industry-wheel').innerText(), /군수\s*1\/10/);
  assert.match(await page.locator('#tooltip').innerText(), /기반시설 효율 3\/5/);
  assert.match(await page.locator('#tooltip').innerText(), /건설 중 1건/);
  fs.mkdirSync('test-results', { recursive: true });
  await page.screenshot({ path: 'test-results/10-construction-map.png' });
  await page.mouse.click(x, y, { button: 'right' });
  assert.ok(await page.locator('#construction-map').isHidden());
  assert.ok(await page.locator('#construction-panel').isVisible());
  assert.equal(await page.locator('[data-lens=political]').getAttribute('aria-pressed'), 'true');
  assert.equal(await page.locator('[data-job]').count(), 1);
  await page.mouse.click(x, y);
  assert.equal(await page.locator('[data-job]').count(), 1);
  await page.locator('#open-construction').click();
  assert.ok(await page.locator('#construction-map').isVisible());
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(300);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await page.screenshot({ path: 'test-results/11-construction-map-mobile.png', fullPage: true });
  assert.deepEqual(errors, []);
  console.log(
    'PASS: top tab, 12 round icons, queue stripes/reorder, province charts, infrastructure, pending marker, right-click keeps panel, re-entry, mobile.',
  );
} finally {
  await browser.close();
}
