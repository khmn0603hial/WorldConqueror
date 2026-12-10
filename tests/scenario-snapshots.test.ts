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
import { seedWesternSupply1939 } from '../src/engine/scenario-western-supply.ts';
import { capitals, isSupplyHub, pathsFrom, portLevel, territory } from '../src/engine/railway.ts';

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

test('In 1939 most western homeland states have a hub connected by rail to a capital or port', () => {
  const world = read('../public/world.json');
  const context = createConstructionContext(world, read('../public/construction-profiles.json'));
  const { state } = read('../public/scenarios/1939.json');
  const ready = seedWesternSupply1939(state, context);
  const countries = ['FRA', 'GER', 'GBR', 'BEL', 'HOL', 'LUX', 'IRE', 'SPR', 'POR', 'ITA', 'SWI'];
  let total = 0;
  let served = 0;
  for (const country of countries) {
    const own = (id: string) => territory(ready, context, id) === country;
    const ports = [...context.profiles.keys()].filter((id) => own(id) && portLevel(ready, id) > 0);
    const capital = ready.army?.capitals?.[country] ?? capitals(context).get(country);
    const connected = pathsFrom(
      context,
      [...ports, ...(capital && own(capital) ? [capital] : [])],
      own,
      ready.supply!.rails,
    );
    for (const region of world.states.filter(
      (r) => r.ownerId === country && r.coreCountryIds.includes(country),
    )) {
      total++;
      if (
        region.provinceIds.some(
          (id) => connected(id).length && isSupplyHub(ready, context.profiles.get(id)!),
        )
      )
        served++;
    }
  }
  assert.ok(served / total > 0.9, `Connected western hubs in ${served} of ${total} states`);
});
