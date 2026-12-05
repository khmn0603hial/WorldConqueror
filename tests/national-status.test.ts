import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { urbanPopulation, CITY_POPULATIONS } from '../src/engine/city-population.ts';
import { drawCityMarker } from '../src/render/city-marker.ts';
const world = JSON.parse(fs.readFileSync('public/world.json', 'utf8'));
test('Population sums existing cities, excludes unknown observations and uses historical source years', () => {
  const own = world.cities.filter((c) => c.ownerId === 'USA');
  const expected = own.reduce((sum, c) => sum + (CITY_POPULATIONS[c.id]?.population ?? 0), 0);
  assert.equal(urbanPopulation(world.cities, 'USA').population, expected);
  assert.equal(CITY_POPULATIONS['new-york'].population, 6930446);
  assert.equal(CITY_POPULATIONS['den-city-178'].population, 617069);
  assert.equal(CITY_POPULATIONS['ger-city-12'].population, 315794);
  assert.equal(urbanPopulation(world.cities, 'ICE').known, 0);
  const ids = new Set(world.cities.map((c) => c.id));
  for (const [id, record] of Object.entries(CITY_POPULATIONS)) {
    assert.ok(ids.has(id));
    assert.ok(record.population > 0);
    assert.ok(record.year >= 1920 && record.year <= 1940);
    if (!record.approximate) assert.match(record.sourceUrl, /^https:/);
    else assert.equal(record.sourceId, 'scenario-estimate');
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
