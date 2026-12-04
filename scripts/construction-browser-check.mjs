import { chromium } from 'playwright';
import assert from 'node:assert/strict';
const browser = await chromium.launch({
  executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  headless: true,
});
const page = await browser.newPage({ viewport: { width: 1600, height: 1000 } }),
  errors = [];
page.on('pageerror', (e) => errors.push(e.message));
const tick = async (n) => {
  for (let i = 0; i < n; i++) await page.locator('#tick-once').click();
};
const save = async () => {
  await page.waitForTimeout(500);
  return page.evaluate(() => {
    const key = Object.keys(localStorage).find((k) => k.startsWith('iron-and-ink:construction:'));
    return { key, state: JSON.parse(localStorage.getItem(key)) };
  });
};
try {
  await page.goto(process.env.TEST_URL ?? 'http://127.0.0.1:1930');
  await page.locator('#start-country').click();
  await page.locator('#open-territories').click();
  await page.locator('#territory-search').fill('베를린');
  await page.locator('#finder-results [data-city=berlin]').click();
  await page.locator('#open-construction').click();
  await page.locator('[data-build=CIVILIAN_COMPLEX]').click({ modifiers: ['Shift'] });
  assert.equal(await page.locator('[data-job]').count(), 6);
  await tick(45);
  assert.equal(await page.locator('#construction-inspector .factory-slot.occupied').count(), 6);
  await page.locator('.province-more summary').click();
  await page.locator('[data-damage]').click();
  assert.equal(await page.locator('#construction-inspector .factory-slot.occupied').count(), 4);
  const damaged = await save();
  assert.equal(damaged.state.nations.GER.steel, 80);
  assert.match(await page.locator('#news-ticker').innerText(), /강제 철거/);
  await page.locator('[data-quick-build=FORTIFICATIONS]').click();
  await tick(1);
  await page.locator('[data-queue-cancel]').click();
  assert.ok((await save()).state.nations.GER.creditIC > 0);
  // Simulate the previous reviewed map fingerprint: existing province IDs must migrate intact.
  const before = await save();
  await page.evaluate(async (saved) => {
    const profiles = await (await fetch(new URL('construction-profiles.json', location.href))).json();
    localStorage.setItem(
      `iron-and-ink:construction:v1:${profiles.previousWorldSha256}`,
      JSON.stringify(saved.state),
    );
    localStorage.removeItem(saved.key);
  }, before);
  await page.reload();
  await page.locator('#resume').click();
  await page.locator('#open-construction').click();
  await page.locator('#open-territories').click();
  await page.locator('#territory-search').fill('베를린');
  await page.locator('#finder-results [data-city=berlin]').click();
  assert.equal(await page.locator('#construction-inspector .factory-slot.occupied').count(), 4);
  assert.match(await page.locator('#toggle-clock').innerText(), /재생/);
  assert.deepEqual(errors, []);
  console.log(
    'PASS: maximum build, completion, infrastructure demolition, salvage, cancellation refund, old-map save migration, paused reload.',
  );
} finally {
  await browser.close();
}
