import { chromium } from 'playwright';
import assert from 'node:assert/strict';
const browser = await chromium.launch({
  executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  headless: true,
});
const page = await browser.newPage({ viewport: { width: 1600, height: 1000 } });
try {
  await page.goto(process.env.TEST_URL ?? 'http://127.0.0.1:1930');
  await page.locator('#start-country').click();
  const dial = page.locator('.time-telegraph');
  const box = await dial.boundingBox();
  const pivot = { x: box.x + box.width / 2, y: box.y + box.height - 9 };
  await page.mouse.move(pivot.x, pivot.y - 35);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width - 6, pivot.y - 7, { steps: 12 });
  await page.mouse.up();
  assert.equal(await page.locator('#time-speed').inputValue(), '5');
  assert.equal(await dial.evaluate((e) => e.style.getPropertyValue('--lever-angle')), '75deg');
  await page.locator('#toggle-clock').click();
  await page.waitForTimeout(1100);
  await page.locator('#toggle-clock').click();
  assert.match(await page.locator('#game-date').innerText(), /1930 · 01 · 03/);
  await page.mouse.move(box.x + box.width - 6, pivot.y - 7);
  await page.mouse.down();
  await page.mouse.move(box.x + 6, pivot.y - 7, { steps: 12 });
  await page.mouse.up();
  assert.equal(await page.locator('#time-speed').inputValue(), '1');
  await page.locator('[data-metric=unemployment] .national-metric-icon').hover();
  await page.waitForTimeout(250);
  assert.equal(await page.locator('#icon-hint').isVisible(), true);
  await page.locator('[data-metric=unemployment] b').hover();
  await page.waitForTimeout(250);
  assert.equal(await page.locator('#icon-hint').isVisible(), false);
  await page.locator('#open-territories').click();
  assert.equal(await page.locator('#territory-search').isVisible(), true);
  await page.locator('#close-finder').click();
  assert.equal(await page.locator('#territory-search').isVisible(), false);
  await page.locator('#open-territories').click();
  assert.equal(await page.locator('#territory-search').isVisible(), true);
  await page.locator('#territory-search').fill('베를린');
  await page.locator('#finder-results [data-city=berlin]').click();
  await page.locator('#open-construction').click();
  await page.locator('[data-quick-build=FORTIFICATIONS]').click();
  await page.locator('#tick-once').click();
  const date = await page.locator('#game-date').innerText();
  await page.waitForTimeout(500);
  const storage = await page.evaluate(async () => {
    const profiles = await fetch(new URL('construction-profiles.json', location.href)).then((r) =>
      r.json(),
    );
    const all = Object.fromEntries(Object.entries(localStorage));
    const key = 'iron-and-ink:construction:v1:' + profiles.worldSha256;
    all['iron-and-ink:construction:v1:' + profiles.previousWorldSha256] = all[key];
    delete all[key];
    return all;
  });
  const migrated = await browser.newContext();
  await migrated.addInitScript((values) => {
    for (const [k, v] of Object.entries(values)) localStorage.setItem(k, v);
  }, storage);
  const restored = await migrated.newPage();
  await restored.goto(process.env.TEST_URL ?? 'http://127.0.0.1:1930');
  await restored.locator('#resume').click();
  assert.equal(await restored.locator('#game-date').innerText(), date);
  await restored.locator('#open-construction').click();
  assert.equal(await restored.locator('[data-job]').count(), 1);
  assert.equal(await restored.locator('[data-metric=civilian] b').innerText(), '24');
  await migrated.close();
  console.log(
    'PASS: pointer drag reaches 1 and 5, lever points to 75deg and advances 48h, only icons show hints, finder closes/reopens, previous-map clock/factories/queue restore.',
  );
} finally {
  await browser.close();
}
