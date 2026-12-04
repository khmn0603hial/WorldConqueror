import { chromium } from 'playwright';
import assert from 'node:assert/strict';
const browser = await chromium.launch({
  executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  headless: true,
});
const page = await browser.newPage({ viewport: { width: 1600, height: 1000 } }),
  errors = [];
page.on('pageerror', (e) => errors.push(e.message));
try {
  await page.goto(process.env.TEST_URL ?? 'http://127.0.0.1:1930');
  assert.equal(await page.locator('[data-country]').count(), 73);
  await page.getByLabel('국가 검색', { exact: true }).fill('일본');
  assert.equal(await page.locator('[data-country]').count(), 1);
  await page.getByLabel('국가 검색', { exact: true }).fill('');
  await page.getByLabel('대륙별 국가 필터').selectOption('유럽');
  assert.equal(await page.locator('[data-country=JPN]').count(), 0);
  await page.getByLabel('대륙별 국가 필터').selectOption('전체');
  await page.locator('#start-country').click();
  const world = await page.evaluate(
    async () => await (await fetch(new URL('world.json', location.href))).json(),
  );
  const game = await page.evaluate(() => JSON.parse(localStorage.getItem('iron-and-ink:scenario:v1')));
  assert.equal(game.playerCountryId, 'GER');
  assert.equal(Object.values(game.relations).filter((r) => r === 'ENEMY').length, 72);
  for (const tag of ['GER', 'AST', 'FIN', 'ICE', 'CHN', 'USA']) {
    if (tag !== 'GER') {
      await page.locator('#change-scenario').click();
      await page.locator(`[data-country=${tag}]`).click();
      await page.locator('#start-country').click();
    }
    await page.locator('#open-territories').click();
    const city = world.cities.find((c) => c.ownerId === tag && c.capital);
    const state = city
      ? world.states.find((s) => s.id === city.stateId)
      : world.states.find((s) => s.ownerId === tag && s.isCapital);
    await page.locator('#territory-search').fill(city?.name ?? state.name);
    if (city) await page.locator(`#finder-results [data-city="${city.id}"]`).click();
    else await page.locator(`#finder-results [data-state="${state.id}"]`).click();
    assert.equal(await page.locator('[data-province]').count(), state.provinceIds.length);
    assert.equal(await page.locator('.right-panel').count(), 0);
  }
  for (const lens of ['states', 'provinces', 'cores', 'terrain', 'political']) {
    await page.locator(`[data-lens=${lens}]`).click();
    assert.equal(await page.locator(`[data-lens=${lens}]`).getAttribute('aria-pressed'), 'true');
  }
  const zoom = await page.locator('#zoom-value').textContent();
  await page.locator('#zoom-in').click();
  await page.waitForTimeout(60);
  assert.notEqual(await page.locator('#zoom-value').textContent(), zoom);
  await page.locator('#help').click();
  assert.ok(await page.locator('#info-dialog').isVisible());
  await page.keyboard.press('Escape');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(100);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  assert.deepEqual(errors, []);
  console.log(
    'PASS: 73 countries, search/filter, player/enemies, finder, capitals/province counts, no right panel, lenses, zoom, help, mobile.',
  );
} finally {
  await browser.close();
}
