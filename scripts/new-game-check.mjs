import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import fs from 'node:fs';
fs.mkdirSync('test-results', { recursive: true });
const browser = await chromium.launch({
  executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  headless: true,
});
const page = await browser.newPage({ viewport: { width: 1600, height: 1000 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
const text = (id) => page.locator(id).innerText();
async function visibleStart() {
  const box = await page.locator('#start-country').boundingBox();
  const size = page.viewportSize();
  assert.ok(
    box &&
      box.x >= 0 &&
      box.y >= 0 &&
      box.x + box.width <= size.width &&
      box.y + box.height <= size.height,
  );
  assert.ok(box.x + box.width > size.width - 60);
}
try {
  await page.goto(process.env.TEST_URL ?? 'http://127.0.0.1:1930');
  await visibleStart();
  await page.screenshot({ path: 'test-results/new-game-selection.png' });
  await page.locator('#start-country').click();
  await page.locator('#tick-once').click();
  await page.waitForTimeout(500);
  await page.evaluate(() => {
    const key = Object.keys(localStorage).find((k) => k.startsWith('iron-and-ink:construction:'));
    const saved = JSON.parse(localStorage.getItem(key));
    saved.tick = 3200;
    saved.elapsedHours = 2;
    saved.allocation = 0;
    saved.events = [{ id: 99999, nationId: 'GER', type: 'DEMOLITION', text: 'STALE NOTICE' }];
    localStorage.setItem(key, JSON.stringify(saved));
  });
  // Avoid pagehide saving the in-memory session over the injected fixture.
  const storage = await page.evaluate(() => Object.fromEntries(Object.entries(localStorage)));
  const fresh = await browser.newContext({ viewport: { width: 1600, height: 1000 } });
  await fresh.addInitScript((data) => {
    if (!sessionStorage.seeded) {
      for (const [k, v] of Object.entries(data)) localStorage.setItem(k, v);
      sessionStorage.seeded = '1';
    }
  }, storage);
  const resumed = await fresh.newPage();
  await resumed.goto(process.env.TEST_URL ?? 'http://127.0.0.1:1930');
  await resumed.locator('#start-country').waitFor();
  assert.match(await resumed.locator('#game-date').innerText(), /1930 · 01 · 01 00/);
  await resumed.locator('#resume').click();
  assert.match(await resumed.locator('#game-date').innerText(), /1932/);
  assert.equal(await resumed.locator('#news-ticker').isVisible(), false);
  await resumed.locator('#change-scenario').click();
  await resumed.locator('#start-country').click();
  assert.match(await resumed.locator('#game-date').innerText(), /1930 · 01 · 01 00/);
  await resumed.waitForTimeout(500);
  const reset = await resumed.evaluate(() =>
    JSON.parse(
      localStorage.getItem(
        Object.keys(localStorage).find((k) => k.startsWith('iron-and-ink:construction:')),
      ),
    ),
  );
  assert.equal(reset.tick, 0);
  assert.equal(reset.elapsedHours, 0);
  assert.equal(reset.queue.length, 0);
  assert.equal(reset.events.length, 0);
  assert.equal(reset.allocation, 100);
  await fresh.close();
  await page.locator('#open-territories').click();
  await page.locator('#territory-search').fill('베를린');
  await page.locator('#finder-results [data-city=berlin]').click();
  await page.locator('#open-construction').click();
  await page.locator('[data-build=MILITARY_ARSENAL]').click({ modifiers: ['Shift'] });
  assert.deepEqual(await page.locator('.assigned-factory-count').allTextContents(), [
    '15',
    '10',
    ...Array((await page.locator('[data-job]').count()) - 2).fill('0'),
  ]);
  assert.equal(await page.locator('input[type=number], #ic-allocation').count(), 0);
  await page.locator('#tick-once').click();
  await page.locator('.province-more summary').click();
  await page.locator('[data-damage]').click();
  assert.equal(await page.locator('#news-ticker').isVisible(), true);
  await page.waitForTimeout(5200);
  await page.locator('#tick-once').click();
  assert.equal(await page.locator('#placement-status').isVisible(), false);
  assert.equal(await page.locator('#news-ticker').isVisible(), false);
  await page.screenshot({ path: 'test-results/new-game-construction.png' });
  await page.locator('#change-scenario').click();
  await page.setViewportSize({ width: 390, height: 844 });
  await visibleStart();
  await page.screenshot({ path: 'test-results/new-game-selection-mobile.png' });
  assert.deepEqual(errors, []);
  console.log(
    'PASS: visible start desktop/mobile; explicit resume; new game resets clock/jobs/events; automatic factory counts; transient notices.',
  );
} finally {
  await browser.close();
}
