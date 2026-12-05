import { chromium } from 'playwright';
import assert from 'node:assert/strict';
const browser = await chromium.launch({
  executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  headless: true,
});
const page = await browser.newPage({ viewport: { width: 1600, height: 1000 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
try {
  await page.goto(process.env.TEST_URL ?? 'http://127.0.0.1:1930');
  await page.locator('[data-country=USA]').click();
  assert.equal(await page.locator('#nation-medallion').getAttribute('data-nation'), 'USA');
  await page.locator('#start-country').click();
  assert.equal(await page.locator('[data-metric=civilian] b').innerText(), '24');
  assert.equal(await page.locator('[data-metric=military] b').innerText(), '8');
  assert.match(
    await page.locator('[data-metric=population] .national-metric-icon').getAttribute('data-hint'),
    /게임에 구현된 도시/,
  );
  await page.locator('[data-time-speed="5"]').click();
  assert.equal(await page.locator('#time-speed').inputValue(), '5');
  await page.locator('#toggle-clock').click();
  await page.waitForTimeout(1100);
  await page.locator('#toggle-clock').click();
  assert.match(await page.locator('#game-date').innerText(), /1930 · 01 · 03/);
  await page.locator('#time-speed').focus();
  await page.keyboard.press('ArrowLeft');
  assert.equal(await page.locator('#time-speed').inputValue(), '4');
  await page.locator('#open-territories').click();
  await page.locator('#territory-search').fill('뉴욕');
  await page.locator('#finder-results [data-city=new-york]').click();
  assert.match(await page.locator('.selected-city-population').innerText(), /6,930,446명/);
  for (let i = 0; i < 25; i++) await page.locator('#zoom-in').click();
  assert.equal(await page.locator('#zoom-value').innerText(), '6000%');
  await page.screenshot({ path: 'test-results/national-desktop.png' });
  await page.locator('#change-scenario').click();
  await page.locator('[data-country=ICE]').click();
  await page.locator('#start-country').click();
  assert.equal(await page.locator('[data-metric=civilian] b').innerText(), '5');
  await page.setViewportSize({ width: 390, height: 844 });
  assert.equal(await page.locator('#nation-medallion').isVisible(), true);
  await page.screenshot({ path: 'test-results/national-mobile.png' });
  assert.deepEqual(errors, []);
  console.log(
    'PASS: circular national flag, civilian/military/population status, 5-speed lever/keyboard and 48-hour clock, clicked city population, Iceland minimum 5.',
  );
} finally {
  await browser.close();
}
