import { STARTING_INDUSTRY } from '../src/data/nation-industry.ts';
import { withMinorCities } from '../src/engine/settlements.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createConstructionContext } from '../src/engine/construction/context.ts';
import { createConstructionState } from '../src/engine/construction/state.ts';
import { initializeFactoryEconomy } from '../src/engine/construction/factory-economy.ts';
import { ensureScenarioIndustry } from '../src/engine/construction/initial-industry.ts';
import { restoreConstruction } from '../src/engine/construction/persistence.ts';
import { getMaxAllowedSlots } from '../src/engine/construction/rules.ts';
const world = withMinorCities(
  JSON.parse(fs.readFileSync('public/world.json', 'utf8')),
  JSON.parse(fs.readFileSync('public/minor-cities.json', 'utf8')),
);
const context = createConstructionContext(
  world,
  JSON.parse(fs.readFileSync('public/construction-profiles.json', 'utf8')),
);
const targets = Object.fromEntries(
  world.countries
    .filter((c) => c.playable)
    .map((c) => [
      c.id,
      STARTING_INDUSTRY[c.id]?.civilian ??
        (c.category === 'nordic' ? 8 : c.category === 'china' ? 12 : 5),
    ]),
);
test('All 73 nations start with at least five actual factories, including two-province Iceland', () => {
  const state = ensureScenarioIndustry(
    initializeFactoryEconomy(createConstructionState(), context, targets),
    context,
    targets,
  );
  for (const [id, target] of Object.entries(targets))
    assert.equal(state.nations[id].buildingCounts.CIVILIAN_COMPLEX, target, id);
  for (const [id, p] of Object.entries(state.provinces))
    assert.ok(p.factorySlots.length <= getMaxAllowedSlots(p, context.profiles.get(id)!.urbanTier), id);
  for (const id of ['USA', 'JPN', 'GER', 'GBR', 'FRA', 'SOV']) {
    assert.equal(state.nations[id].buildingCounts.MILITARY_ARSENAL, STARTING_INDUSTRY[id].military);
    const hubs = Object.values(state.provinces).filter(
      (p) => context.profiles.get(p.id)?.ownerId === id && p.factorySlots.length,
    );
    assert.ok(hubs.length >= 6, id);
    assert.ok(
      hubs.every((p) => (context.profiles.get(p.id)?.industryWeight ?? 0) > 0),
      id,
    );
  }
  assert.equal(ensureScenarioIndustry(state, context, targets), state);
  const restored = restoreConstruction(JSON.stringify(state), context);
  assert.equal(ensureScenarioIndustry(restored, context, targets), restored);
});
test('Industry upgrade preserves player-completed factories and demolition targets', () => {
  let state = initializeFactoryEconomy(createConstructionState(), context, { USA: 24 });
  const outside = [...context.profiles.values()].find((p) => p.ownerId === 'USA' && !p.industryWeight)!;
  const baseline = Object.values(state.provinces).flatMap((p) => p.factorySlots)[0];
  const origin = Object.values(state.provinces).find((p) => p.factorySlots.includes(baseline))!;
  state = {
    ...state,
    tick: 10,
    provinces: {
      ...state.provinces,
      [origin.id]: { ...origin, factorySlots: origin.factorySlots.filter((f) => f !== baseline) },
      [outside.id]: {
        ...origin,
        id: outside.id,
        infrastructure: 5,
        factorySlots: [{ ...baseline, origin: undefined, completedAt: 5 }],
      },
    },
  };
  const migrated = ensureScenarioIndustry(state, context, { USA: 24 });
  assert.equal(migrated.provinces[outside.id].factorySlots[0].id, baseline.id);
  assert.equal(migrated.provinces[outside.id].factorySlots[0].completedAt, 5);
  assert.equal(migrated.nations.USA.buildingCounts.CIVILIAN_COMPLEX, 25);
});

test('Italian starting industry and level-five infrastructure stay in northern homeland', () => {
  const state = ensureScenarioIndustry(createConstructionState(), context, targets);
  const north = [...context.profiles.values()].filter(
    (p) => p.ownerId === 'ITA' && p.initialInfrastructure === 5,
  );
  assert.ok(north.length > 10);
  assert.ok(north.every((p) => state.provinces[p.id].infrastructure === 5));
  const factories = [...context.profiles.values()].filter(
    (p) => p.ownerId === 'ITA' && (state.provinces[p.id]?.factorySlots.length ?? 0) > 0,
  );
  assert.equal(
    factories.reduce((sum, p) => sum + state.provinces[p.id].factorySlots.length, 0),
    5,
  );
  assert.ok(factories.every((p) => p.homeland && p.initialInfrastructure === 5));
});
