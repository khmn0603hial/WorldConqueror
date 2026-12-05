import { withMinorCities } from '../src/engine/settlements.ts';
import { isCityVisible, MINOR_CITY_ZOOM } from '../src/render/city-visibility.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { urbanPopulation, CITY_POPULATIONS } from '../src/engine/city-population.ts';
import { drawCityMarker } from '../src/render/city-marker.ts';
const base = JSON.parse(fs.readFileSync('public/world.json', 'utf8'));
const minor = JSON.parse(fs.readFileSync('public/minor-cities.json', 'utf8'));
const world = withMinorCities(base, minor);
const totals = JSON.parse(fs.readFileSync('src/data/national-population.json', 'utf8'));
test('Population sums existing cities, excludes unknown observations and uses historical source years', () => {
  const own = world.cities.filter((c) => c.ownerId === 'USA');
  const expected = own.reduce((sum, c) => sum + (CITY_POPULATIONS[c.id]?.population ?? 0), 0);
  assert.equal(urbanPopulation(world.cities, 'USA').population, expected);
  assert.equal(CITY_POPULATIONS['new-york'].population, 6930446);
  assert.equal(CITY_POPULATIONS['den-city-178'].population, 617069);
  assert.equal(CITY_POPULATIONS['ger-city-12'].population, 315794);
  assert.ok(urbanPopulation(world.cities, 'ICE').known > 0);
  const ids = new Set(world.cities.map((c) => c.id));
  for (const [id, record] of Object.entries(CITY_POPULATIONS)) {
    assert.ok(ids.has(id));
    assert.ok(record.population > 0);
    assert.ok(record.year >= 1920 && record.year <= 1940);
    if (!record.approximate) assert.match(record.sourceUrl, /^https:/);
    else assert.ok(['scenario-estimate', 'national-population-allocation'].includes(record.sourceId));
  }
  assert.ok(Object.keys(CITY_POPULATIONS).length >= 295);
});
test('Capital markers use five-point star geometry; other cities use circles', () => {
  const calls: string[] = [];
  const ctx = new Proxy(
    {},
    { get: (_, key) => () => calls.push(String(key)), set: () => true },
  ) as Parameters<typeof drawCityMarker>[0];
  drawCityMarker(ctx, 100, 100, true, 4);
  assert.equal(calls.filter((c) => c === 'lineTo').length, 9);
  assert.equal(calls.includes('arc'), false);
  calls.length = 0;
  drawCityMarker(ctx, 100, 100, false, 4);
  assert.equal(calls.filter((c) => c === 'arc').length, 1);
  assert.equal(calls.includes('lineTo'), false);
});

test('Minor settlement catchments exactly match ownership totals including colonies', () => {
  for (const c of world.countries.filter((c) => c.playable))
    assert.equal(urbanPopulation(world.cities, c.id).population, totals[c.id].population, c.id);
  const small = minor.find((c) => !c.capital)!;
  assert.equal(isCityVisible(small, MINOR_CITY_ZOOM - 1), false);
  assert.equal(isCityVisible(small, MINOR_CITY_ZOOM), true);
  assert.ok(totals.GBR.territories.length > 20);
  assert.ok(totals.JPN.territories.some((t) => t.core === 'KOR'));
  assert.equal(world.cities.length, base.cities.length + minor.length);
  assert.equal(new Set(world.cities.map((c) => c.id)).size, world.cities.length);
  assert.ok(minor.every((c) => world.provinces.find((p) => p.id === c.provinceId)?.cityId === c.id));
});
