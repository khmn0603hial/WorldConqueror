import { chromium } from 'playwright';
import assert from 'node:assert/strict';
const browser = await chromium.launch({
  executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  headless: true,
});
const page = await browser.newPage({ viewport: { width: 1600, height: 1000 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
const camera = () => page.locator('#world-map').getAttribute('data-camera').then(JSON.parse);
try {
  await page.goto(process.env.TEST_URL ?? 'http://127.0.0.1:1930');
  await page.locator('#start-country').click();
  await page.locator('#toggle-panels').click();
  await page.locator('#world-fit').click();
  const box = await page.locator('#world-map').boundingBox();
  // Repeated seam crossings plus wheel operations while pointer remains down.
  await page.mouse.move(800, 400);
  await page.mouse.down();
  for (let i = 0; i < 18; i++) {
    await page.mouse.move(i % 2 ? 200 : 1400, 400, { steps: 4 });
    await page.mouse.wheel(0, i % 2 ? 180 : -180);
    const c = await camera(),
      x = (c.width / 2 - c.tx) / c.k;
    assert.ok(x >= -1e-7 && x < 360 + 1e-7);
    assert.ok(c.ty <= 1e-7);
    assert.ok(c.ty + 180 * c.k >= c.height - 1e-7);
  }
  await page.mouse.up();
  // Bring Berlin into the right-hand copy by putting the seam near the center.
  await page.locator('#world-fit').click();
  await page.evaluate(() => {
    const el = document.querySelector('#world-map');
    el.focus();
  });
  for (let i = 0; i < 12; i++) await page.keyboard.press('ArrowRight');
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  const c = await camera();
  const positions = [-360, 0, 360]
    .map((offset) => ({ x: (193.405 + offset) * c.k + c.tx, y: 37.48 * c.k + c.ty }))
    .filter((p) => p.x > 10 && p.x < c.width - 10 && p.y > 10 && p.y < c.height - 10);
  assert.ok(positions.length);
  await page.mouse.click(box.x + positions[0].x, box.y + positions[0].y);
  assert.match(await page.locator('.province-detail').textContent(), /베를린/);
  await page.locator('#toggle-panels').click();
  await page.selectOption('#time-speed', '5');
  await page.locator('#toggle-clock').click();
  await page.waitForTimeout(1100);
  await page.locator('#toggle-clock').click();
  assert.match(await page.locator('#game-date').innerText(), /03 00시/);
  await page.selectOption('#time-speed', '3');
  await page.locator('#toggle-clock').click();
  await page.waitForTimeout(1100);
  await page.locator('#toggle-clock').click();
  assert.match(await page.locator('#game-date').innerText(), /03 06시/);
  await page.locator('[data-lens=terrain]').click();
  await page.waitForFunction(() => document.querySelector('.map-surface').dataset.ready === 'true');
  await page.screenshot({ path: 'test-results/09-wrapped-terrain.png' });
  assert.deepEqual(errors, []);
  console.log(
    'PASS: seam camera, mixed drag/wheel, original-ID picking on a repeated world, terrain, speed 3/5.',
  );
} finally {
  await browser.close();
}
