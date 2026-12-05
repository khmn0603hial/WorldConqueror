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
  for (const [id, civilian, military] of [
    ['USA', 100, 5],
    ['GBR', 50, 15],
    ['FRA', 30, 5],
    ['GER', 25, 3],
    ['JPN', 20, 20],
    ['ITA', 5, 0],
  ]) {
    await page.locator(`[data-country="${id}"]`).click();
    await page.locator('#start-country').click();
    assert.equal(await page.locator('[data-metric=civilian] b').innerText(), String(civilian), id);
    assert.equal(await page.locator('[data-metric=military] b').innerText(), String(military), id);
    assert.match(
      await page.locator('[data-metric=population] .national-metric-icon').getAttribute('data-hint'),
      /식민지 포함/,
    );
    await page.locator('#change-scenario').click();
  }
  await page.locator('[data-country="USA"]').click();
  await page.locator('#start-country').click();
  const minor = JSON.parse(fs.readFileSync('public/minor-cities.json', 'utf8')).find(
    (c) => c.ownerId === 'USA' && !c.capital,
  );
  await page.locator('#open-territories').click();
  await page.locator('#territory-search').fill(minor.name);
  await page.locator(`[data-city="${minor.id}"]`).click();
  assert.doesNotMatch(await page.locator('.selected-city-population').innerText(), /추정|주변 농촌|약 /);

  await page.waitForTimeout(1000);
  await page.screenshot({ path: 'test-results/settlements-local.png' });
  await page.locator('[data-lens=terrain]').click();
  await page.locator('#close-left-panel').click();
  assert.equal(await page.locator('.left-panel').isVisible(), false);
  assert.equal(await page.locator('[data-lens=terrain]').getAttribute('aria-pressed'), 'true');
  const icon = page.locator('[data-metric=unemployment] .national-metric-icon');
  await icon.hover();
  assert.equal(await icon.evaluate((e) => getComputedStyle(e).cursor), 'default');
  await page.waitForTimeout(250);
  assert.equal(await page.locator('#icon-hint').isVisible(), true);
  await page.mouse.move(1200, 400);
  await page.keyboard.press('Home');
  await page.waitForTimeout(1200);
  await page.screenshot({ path: 'test-results/settlements-world.png' });
  await page.locator('#open-territories').click();
  await page.locator('#territory-search').fill('뉴욕');
  await page.locator('#finder-results [data-city]').first().click();
  await page.locator('#open-construction').click();
  await page.locator('[data-quick-build=FORTIFICATIONS]').first().click();
  const speed = page.locator('.construction-speed').first();
  await speed.hover();
  await page.waitForTimeout(300);
  assert.match(await page.locator('#icon-hint').innerText(), /투입률 100%/);
  assert.match(await page.locator('#icon-hint').innerText(), /기반시설 Lv\.\d · \+\d+%/);
  assert.match(await page.locator('#icon-hint').innerText(), /속도 보너스 합계/);
  assert.equal(await page.locator('#tick-once, #help, #map-caption, .statusbar, .map-actions, #toggle-labels').count(), 0);
  const rail = await page.locator('.map-toolbar').boundingBox();
  assert.ok(rail.x > 1400 && rail.height > rail.width);
  await page.screenshot({ path: 'test-results/speed-tooltip.png' });
  assert.deepEqual(errors, []);
  console.log(
    'PASS: six nation factory counts, colonial population hint, minor settlement population/focus, full left-panel close, no question-mark cursor.',
  );
} finally {
  await browser.close();
}
