import { chromium } from 'playwright';
import assert from 'node:assert/strict';
const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe' });
const page = await browser.newPage({ viewport: { width: 1440, height: 760 } });
try {
  await page.goto(process.env.TEST_URL ?? 'http://127.0.0.1:1930');
  const check = async (id) => {
    const viewport = page.locator('#' + id);
    const rail = page.locator(`[data-scroll-for="${id}"]`);
    const top = () => viewport.evaluate(el => el.scrollTop);
    await viewport.evaluate(el => { el.scrollTop = 0; });
    assert.ok(await viewport.evaluate(el => el.scrollHeight > el.clientHeight), id + ' overflow');
    await viewport.hover();
    await page.mouse.wheel(0, 100);
    await page.waitForTimeout(100);
    assert.ok(await top() > 0, id + ' wheel');
    await viewport.evaluate(el => { el.scrollTop = 0; });
    await page.waitForTimeout(75);
    const thumb = await rail.locator('.scroll-thumb').boundingBox();
    const track = await rail.boundingBox();
    await page.mouse.move(thumb.x + thumb.width/2, thumb.y + thumb.height/2);
    await page.mouse.down();
    await page.mouse.move(thumb.x + thumb.width/2, track.y + track.height - 4, {steps:6});
    await page.mouse.up();
    assert.ok(await viewport.evaluate(el => el.scrollTop >= el.scrollHeight - el.clientHeight - 6), id + ' drag');
  };
  await page.locator('[data-country=GER]').waitFor();
  await check('left-content');
  await page.locator('#start-country').click();
  assert.equal(await page.locator('#change-scenario, #change-country').count(), 0);
  await page.locator('#open-resources').click();
  await check('left-content');
  await page.locator('#open-construction').click();
  await check('building-catalog');
  await page.locator('[data-build=SHIPYARD]').click();
  await page.locator('[data-tab=politics]').click();
  await page.mouse.click(1000, 420, {button:'right'});
  assert.match(await page.locator('#office-dossier').innerText(), /의회/);
  console.log('PASS: country selector, resources and construction wheel/rail dragging; politics panel stays open on right-click.');
} finally {
  await browser.close();
}
