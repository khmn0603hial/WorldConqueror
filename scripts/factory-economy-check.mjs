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
  await page.locator('#start-country').click();
  await page.locator('#open-territories').click();
  await page.locator('#territory-search').fill('베를린');
  await page.locator('#finder-results [data-city=berlin]').click();
  await page.locator('#open-construction').click();
  await page.locator('[data-build=MILITARY_ARSENAL]').click({ modifiers: ['Shift'] });
  assert.equal(await page.locator('[data-job]').count(), 5);
  const labels = await page.locator('[data-job]').allTextContents();
  assert.match(labels[0], /15\/15/);
  assert.match(labels[1], /9\/15/);
  assert.match(labels[2], /0\/15/);
  await page.locator('[data-factory-limit]').first().fill('5');
  await page.locator('[data-factory-limit]').first().dispatchEvent('change');
  assert.match(await page.locator('[data-job]').first().innerText(), /5\/15/);
  await page.locator('#tick-once').click();
  assert.ok(Number(await page.locator('[role=progressbar]').first().getAttribute('aria-valuenow')) > 0);
  assert.ok(Number(await page.locator('[role=progressbar]').nth(1).getAttribute('aria-valuenow')) > 0);
  await page.locator('#close-construction').click();
  await page.locator('#open-construction').click();
  assert.equal(await page.locator('[data-job]').count(), 5);
  assert.deepEqual(errors, []);
  console.log(
    'PASS: actual initial factories, 15/9/0 parallel allocation, per-job limit, parallel progress, close/reopen.',
  );
} finally {
  await browser.close();
}
