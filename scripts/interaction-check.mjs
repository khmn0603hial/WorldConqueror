import { chromium } from 'playwright';
import fs from 'node:fs';
const browser = await chromium.launch({
  executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  headless: true,
});
const page = await browser.newPage({ viewport: { width: 1600, height: 1000 }, deviceScaleFactor: 2 });
const errors = [];
page.on('pageerror', (error) => errors.push(error.message));
const stats = (values) => {
  values.sort((a, b) => a - b);
  return {
    frames: values.length,
    meanMs: +(values.reduce((sum, n) => sum + n, 0) / values.length).toFixed(2),
    p95Ms: +values[Math.floor(values.length * 0.95)].toFixed(2),
    p99Ms: +values[Math.floor(values.length * 0.99)].toFixed(2),
    maxMs: +values.at(-1).toFixed(2),
    over33ms: values.filter((n) => n > 33.4).length,
    over50ms: values.filter((n) => n > 50).length,
  };
};
async function drag() {
  const box = await page.locator('#world-map').boundingBox();
  await page.mouse.move(box.x + 800, box.y + 400);
  await page.mouse.down({ button: 'middle' });
  const intervals = await page.evaluate(async () => {
    const canvas = document.querySelector('#world-map');
    const r = canvas.getBoundingClientRect();
    const samples = [];
    let last = 0;
    for (let i = 0; i < 240; i++) {
      const t = await new Promise(requestAnimationFrame);
      if (last) samples.push(t - last);
      last = t;
      canvas.dispatchEvent(
        new PointerEvent('pointermove', {
          pointerId: 1,
          bubbles: true,
          clientX: r.x + 800 + Math.sin(i / 25) * 260,
          clientY: r.y + 400 + Math.sin(i / 30) * 120,
        }),
      );
    }
    return samples;
  });
  await page.mouse.up({ button: 'middle' });
  await page.waitForTimeout(500);
  return stats(intervals);
}
try {
  await page.goto(process.env.TEST_URL ?? 'http://127.0.0.1:1930');
  await page.waitForSelector('#start-country');
  await page.locator('[data-country=GER]').click();
  await page.locator('#start-country').click();
  await page.locator('[data-lens=provinces]').click();
  await page.waitForTimeout(1000);
  const germany = await drag();
  await page.keyboard.press('Home');
  await page.evaluate(() => document.querySelector('.workspace').classList.toggle('panels-hidden'));
  const box = await page.locator('#world-map').boundingBox();
  const k = Math.min(box.width / 380, box.height / 190);
  await page.mouse.move(box.x + box.width / 2 - 30 * k, box.y + box.height / 2 - 10 * k);
  await page.mouse.wheel(0, -1800);
  await page.waitForTimeout(1000);
  const ocean = await drag();
  await page.evaluate(() => document.querySelector('.workspace').classList.toggle('panels-hidden'));
  await page.locator('#open-territories').click();
  await page.locator('#territory-search').fill('베를린');
  await page.locator('#finder-results [data-city=berlin]').click();
  await page.locator('#open-construction').click();
  await page.locator('[data-quick-build=INFRASTRUCTURE]').click();
  await page.locator('#toggle-clock').click();
  await page.waitForTimeout(1000);
  const selectedAndBuilding = await drag();
  await page.locator('#toggle-clock').click();
  await page.locator('#open-resources').click();
  await page.locator('[data-time-speed="5"]').click();
  await page.locator('#toggle-clock').click();
  const resourcesAndClock = await drag();
  await page.locator('#toggle-clock').click();
  await page.locator('#open-construction').click();
  await page.locator('[data-build=SHIPYARD]').click();
  const planning = await drag();
  const result = { germany, ocean, selectedAndBuilding, resourcesAndClock, planning, errors, viewport: [1600, 1000], deviceDpr: 2 };
  fs.mkdirSync('test-results', { recursive: true });
  fs.writeFileSync(
    `test-results/interaction-${process.argv[2] ?? 'current'}.json`,
    JSON.stringify(result, null, 2),
  );
  console.log(JSON.stringify(result));
  if (errors.length) process.exitCode = 1;
} finally {
  await browser.close();
}
