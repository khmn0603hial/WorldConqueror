import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const browser = await chromium.launch({
  executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  headless: true,
});
const page = await browser.newPage({ viewport: { width: 1600, height: 1000 } }),
  errors = [];
page.on('pageerror', (error) => errors.push(error.message));
const base = process.env.TEST_URL ?? 'http://127.0.0.1:1930';
async function dragRail(id) {
  const rail = page.locator(`[data-scroll-for=${id}]`);
  await rail.scrollIntoViewIfNeeded();
  await page.waitForTimeout(70);
  assert.equal(await rail.getAttribute('aria-disabled'), 'false');
  const box = await rail.boundingBox(),
    thumb = await rail.locator('.scroll-thumb').boundingBox();
  await page.mouse.move(thumb.x + thumb.width / 2, thumb.y + thumb.height / 2);
  await page.mouse.down();
  await page.mouse.move(thumb.x + thumb.width / 2, Math.min(box.y + box.height - 12, thumb.y + 70), {
    steps: 8,
  });
  await page.mouse.up();
  assert.ok((await page.locator(`#${id}`).evaluate((el) => el.scrollTop)) > 0, `${id} did not scroll`);
  await rail.focus();
  await page.keyboard.press('Home');
  assert.equal(await page.locator(`#${id}`).evaluate((el) => el.scrollTop), 0);
}
try {
  await page.goto(base);
  await page.locator('#start-country').click();
  await page.locator('#open-territories').click();
  await page.locator('#territory-search').fill('베를린');
  await page.locator('#finder-results [data-city=berlin]').click();
  await page.locator('#open-construction').click();
  assert.equal(await page.locator('[role=scrollbar]').count(), 3);
  await page.locator('[data-build=CIVILIAN_COMPLEX]').click({ modifiers: ['Shift'] });
  assert.equal(await page.locator('[data-job]').count(), 6);
  await dragRail('construction-document');
  await dragRail('building-catalog');
  await dragRail('construction-queue');
  const selected = page.locator('[data-build=CIVILIAN_COMPLEX]');
  await selected.scrollIntoViewIfNeeded();
  assert.equal(await selected.getAttribute('aria-pressed'), 'true');
  assert.match(
    await selected.locator('.round-building-icon').evaluate((el) => getComputedStyle(el).filter),
    /brightness\(0.76\)/,
  );
  const box = await selected.boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  assert.ok(await selected.evaluate((el) => el.classList.contains('is-pressed')));
  assert.match(await selected.evaluate((el) => getComputedStyle(el).filter), /brightness\(0.68\)/);
  // Release outside the button so the selected blueprint is not toggled off.
  await page.mouse.move(750, 400);
  await page.mouse.up();
  await page.waitForTimeout(180);
  assert.equal(await selected.evaluate((el) => el.classList.contains('is-pressed')), false);
  fs.mkdirSync('test-results', { recursive: true });
  await page.screenshot({ path: 'test-results/14-construction-book.png' });
  await page.getByRole('button', { name: '건설창 닫기', exact: true }).click();
  assert.ok(await page.locator('.left-panel').isHidden());
  assert.equal(await page.locator('#open-construction').getAttribute('aria-pressed'), 'false');
  assert.ok(await page.locator('#construction-map').isHidden());
  await page.locator('#open-construction').click();
  assert.equal(await page.locator('[data-job]').count(), 6);
  await page.locator('[data-province-focus]').first().click();
  await page.locator('#tick-once').click();
  assert.ok(Number(await page.locator('[role=progressbar]').first().getAttribute('aria-valuenow')) > 0);
  while (await page.locator('[data-job]').count())
    await page.locator('[data-queue-cancel]').first().click();
  await page.locator('[data-build=CIVILIAN_COMPLEX]').click();
  await page.locator('[data-place-here]').click();
  for (let i = 0; i < 6; i++) await page.locator('#tick-once').click();
  assert.equal(await page.locator('#construction-inspector .factory-slot.occupied').count(), 1);
  await page.locator('#construction-inspector .factory-slot.occupied .demolish-x').click();
  assert.equal(await page.locator('#construction-inspector .factory-slot.occupied').count(), 1);
  assert.equal(await page.locator('[data-operation=demolish]').count(), 1);
  assert.match(await page.locator('[data-operation=demolish] .queue-name').innerText(), /철거/);
  await page.locator('#tick-once').click();
  assert.equal(await page.locator('#construction-inspector .factory-slot.occupied').count(), 1);
  assert.ok(
    Number(
      await page.locator('[data-operation=demolish] [role=progressbar]').getAttribute('aria-valuenow'),
    ) > 0,
  );
  await page.locator('[data-queue-cancel]').click();
  assert.equal(await page.locator('#construction-inspector .factory-slot.occupied').count(), 1);
  await page.locator('#construction-inspector .factory-slot.occupied .demolish-x').click();
  await page.locator('#tick-once').click();
  assert.equal(await page.locator('#construction-inspector .factory-slot.occupied').count(), 0);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(150);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  assert.ok(await page.locator('#close-construction').isVisible());
  await page.screenshot({ path: 'test-results/15-construction-book-mobile.png', fullPage: true });
  await page.locator('#close-construction').click();
  assert.ok(await page.locator('.left-panel').isHidden());
  assert.deepEqual(errors, []);
  console.log(
    'PASS: three draggable scroll rails, keyboard scrolling, dark pressed and selected buttons, close/reopen preserves queue, ticking, mobile.',
  );
} finally {
  await browser.close();
}
