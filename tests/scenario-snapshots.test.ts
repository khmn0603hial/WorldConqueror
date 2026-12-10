import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { addColonialSubjects } from '../src/engine/colonial-subjects.ts';
import { createConstructionContext } from '../src/engine/construction/context.ts';
import { restoreConstruction } from '../src/engine/construction/persistence.ts';
import { addManchurianFront } from '../src/engine/manchurian-front.ts';
import { correctNorthSakhalin } from '../src/engine/sakhalin.ts';
import { withMinorCities } from '../src/engine/settlements.ts';
import { addSubject } from '../src/engine/war-setup.ts';

const read = (path: string) => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));

test('A late campaign with focus-granted factories can be saved and reloaded', () => {
  const initial = withMinorCities(read('../public/world.json'), read('../public/minor-cities.json'));
  const corrected = correctNorthSakhalin(initial, read('../public/sakhalin-borders.json'));
  const world = addColonialSubjects(
    addSubject(addManchurianFront(corrected, read('../public/manchurian-front.json'))),
  );
  const context = createConstructionContext(world, read('../public/construction-profiles.json'));
  for (const year of [1936, 1939]) {
    const { state } = read(`../public/scenarios/${year}.json`);
    const restored = restoreConstruction(JSON.stringify(state), context);
    assert.equal(restored.tick, state.tick);
    assert.equal(restored.army?.corps.length, state.army.corps.length);
    assert.ok(restored.germanFocus?.completed.includes('relief-works'));
    assert.ok(
      Object.values(restored.provinces).some((province) =>
        province.factorySlots.some((factory) => factory.id === 'focus-relief-works'),
      ),
    );
  }
});

test('Campaign snapshots match the current map and preserve the AI timeline between start dates', () => {
  const map = read('../public/construction-profiles.json');
  const earlier = read('../public/scenarios/1936.json');
  const later = read('../public/scenarios/1939.json');
  for (const [year, snapshot] of [
    [1936, earlier],
    [1939, later],
  ] as const) {
    const state = snapshot.state;
    assert.equal(snapshot.world, map.worldSha256);
    assert.equal(snapshot.revision, 2);
    assert.equal(state.tick, (Date.UTC(year, 0, 1) - Date.UTC(1930, 0, 1)) / 21_600_000);
    assert.ok(state.army.corps.length);
    assert.equal(state.germanFocus.branch, 0);
    assert.ok(state.germanFocus.completed.includes('relief-works'));
    assert.ok(state.germanFocus.completed.includes('mandate'));
    assert.ok(state.army.guarantees.GBR.includes('POL'));
    assert.equal(state.army.factions.GBR.includes('FRA'), year === 1939);
    assert.ok(state.germanFocus.completed.includes('daimler-investment'));
    assert.ok(
      Object.values(state.research).some(
        (research) => (research as { completed: string[] }).completed.length,
      ),
    );
  }
  assert.deepEqual(
    later.state.germanFocus.completed.slice(0, earlier.state.germanFocus.completed.length),
    earlier.state.germanFocus.completed,
  );
});
