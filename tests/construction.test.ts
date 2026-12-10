import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createConstructionState,
  provinceState,
  nationState,
  constructionIC,
} from '../src/engine/construction/state.ts';
import { canConstruct, getMaxAllowedSlots } from '../src/engine/construction/rules.ts';
import { enqueueBuild, cancelBuild, moveQueueItem } from '../src/engine/construction/queue.ts';
import { processConstructionTick } from '../src/engine/construction/tick.ts';
import { damageProvinceInfrastructure } from '../src/engine/construction/damage.ts';
import { restoreConstruction } from '../src/engine/construction/persistence.ts';
import { nationalEffects, provinceEffects } from '../src/engine/construction/effects.ts';
import type {
  BuildingType,
  ConstructionContext,
  ConstructionState,
  UrbanTier,
} from '../src/types/construction.ts';

const context: ConstructionContext = {
  profiles: new Map([
    [
      'metro',
      {
        id: 'metro',
        name: '공업도시',
        ownerId: 'GER',
        urbanTier: 'METROPOLIS',
        isCoastal: false,
        neighborIds: ['rural'],
      },
    ],
    [
      'town',
      { id: 'town', name: '항구', ownerId: 'GER', urbanTier: 'TOWN', isCoastal: true, neighborIds: [] },
    ],
    [
      'rural',
      {
        id: 'rural',
        name: '농촌',
        ownerId: 'GER',
        urbanTier: 'RURAL',
        isCoastal: false,
        neighborIds: ['metro'],
      },
    ],
    [
      'enemy',
      {
        id: 'enemy',
        name: '적국',
        ownerId: 'FRA',
        urbanTier: 'METROPOLIS',
        isCoastal: true,
        neighborIds: [],
      },
    ],
  ]),
};
function build(state: ConstructionState, provinceId: string, type: BuildingType) {
  const result = enqueueBuild(state, context, 'GER', provinceId, type);
  assert.equal(result.ok, true, result.reason);
  let next = result.state;
  for (let i = 0; next.queue.some((j) => j.provinceId === provinceId) && i < 100; i++)
    next = processConstructionTick(next, context);
  assert.equal(next.queue.filter((j) => j.provinceId === provinceId).length, 0);
  return next;
}
test('Every urban tier follows the exact infrastructure slot table', () => {
  const expected = { RURAL: [1, 2, 2, 3, 3], TOWN: [2, 3, 4, 5, 6], METROPOLIS: [2, 4, 6, 8, 10] };
  for (const tier of Object.keys(expected) as UrbanTier[]) {
    assert.deepEqual(
      [1, 2, 3, 4, 5].map((infrastructure) => getMaxAllowedSlots({ infrastructure }, tier)),
      expected[tier],
    );
  }
  assert.equal(getMaxAllowedSlots({ infrastructure: NaN }, 'RURAL'), 1);
  assert.equal(getMaxAllowedSlots({ infrastructure: 50 }, 'TOWN'), 6);
});
test('Ownership, deposits, coast, reserved slots and uniqueness are enforced before enqueue', () => {
  let state = createConstructionState();
  for (const [id, type] of [
    ['enemy', 'CIVILIAN_COMPLEX'],
    ['metro', 'NAVAL_PORT'],
    ['metro', 'HEAVY_SMELTER'],
  ] as const) {
    assert.equal(enqueueBuild(state, context, 'GER', id, type).ok, false);
  }
  state = enqueueBuild(state, context, 'GER', 'metro', 'POWER_STATION').state;
  assert.equal(enqueueBuild(state, context, 'GER', 'metro', 'POWER_STATION').ok, false);
  for (let i = 0; i < 5; i++)
    state = enqueueBuild(state, context, 'GER', 'metro', 'MILITARY_ARSENAL').state;
  assert.equal(state.queue.length, 6);
  assert.equal(enqueueBuild(state, context, 'GER', 'metro', 'CIVILIAN_COMPLEX').ok, false);
  assert.equal(enqueueBuild(state, context, 'GER', 'metro', 'INFRASTRUCTURE').ok, true);
});
test('Ticks are deterministic and immutable; civilian completion increases the next construction budget', () => {
  const initial = createConstructionState(),
    before = JSON.stringify(initial);
  const queued = enqueueBuild(initial, context, 'GER', 'metro', 'CIVILIAN_COMPLEX').state;
  const ticked = processConstructionTick(queued, context);
  assert.equal(ticked.queue[0].investedIC, 29);
  assert.ok(Math.abs(nationState(ticked, 'GER').unemployment - (68 - 29 * 0.005)) < 1e-8);
  assert.equal(JSON.stringify(initial), before);
  assert.deepEqual(processConstructionTick(queued, context), ticked);
  let state = build(initial, 'metro', 'CIVILIAN_COMPLEX');
  assert.equal(constructionIC(state, 'GER'), 25);
  assert.ok(
    Math.abs(nationState(state, 'GER').unemployment - (67.2 - queued.queue[0].totalCostIC * 0.005)) <
      1e-8,
  );
  state = enqueueBuild(state, context, 'GER', 'metro', 'MILITARY_ARSENAL').state;
  assert.equal(processConstructionTick(state, context).queue[0].investedIC, 36.25);
});
test('Refunds are real IC credits; queue changes are nation-scoped', () => {
  let state = enqueueBuild(createConstructionState(), context, 'GER', 'metro', 'CIVILIAN_COMPLEX').state;
  state = processConstructionTick(state, context);
  const id = state.queue[0].id;
  assert.equal(cancelBuild(state, 'FRA', id).ok, false);
  const cancelled = cancelBuild(state, 'GER', id).state;
  assert.equal(nationState(cancelled, 'GER').creditIC, 14.5);
  state = enqueueBuild(state, context, 'GER', 'town', 'NAVAL_PORT').state;
  const second = state.queue[1].id;
  assert.equal(moveQueueItem(state, 'GER', second, -1).state.queue[0].id, second);
  assert.equal(moveQueueItem(state, 'GER', id, -1).ok, false);
});
test('Infrastructure damage demolishes newest factories, recovers their actual cost and updates economic hooks', () => {
  let state = createConstructionState();
  for (let i = 0; i < 6; i++) state = build(state, 'metro', 'CIVILIAN_COMPLEX');
  const factories = state.provinces.metro.factorySlots.map((f) => f.id);
  const before = JSON.stringify(state);
  const damaged = damageProvinceInfrastructure(state, context, 'metro', 1).state;
  assert.equal(JSON.stringify(state), before);
  assert.deepEqual(
    damaged.provinces.metro.factorySlots.map((f) => f.id),
    factories.slice(0, 4),
  );
  assert.equal(nationState(damaged, 'GER').steel, 80);
  assert.equal(constructionIC(damaged, 'GER'), 40);
  assert.ok(nationState(damaged, 'GER').unemployment > nationState(state, 'GER').unemployment);
  assert.equal(damaged.events.at(-1)?.type, 'DEMOLITION');
  assert.ok(damaged.provinces.metro.unrestRisk > 0);
  assert.equal(damageProvinceInfrastructure(state, context, 'metro', -1).ok, false);
});
test('Jobs cannot complete into destroyed capacity; infrastructure can be prioritized to unblock them', () => {
  let state = createConstructionState();
  for (let i = 0; i < 2; i++) state = build(state, 'metro', 'MILITARY_ARSENAL');
  state = enqueueBuild(state, context, 'GER', 'metro', 'CIVILIAN_COMPLEX').state;
  state = damageProvinceInfrastructure(state, context, 'metro', 2).state;
  const blocked = processConstructionTick(state, context);
  assert.equal(blocked.queue[0].investedIC, 0);
  state = enqueueBuild(blocked, context, 'GER', 'metro', 'INFRASTRUCTURE').state;
  state = moveQueueItem(state, 'GER', state.queue[1].id, -1).state;
  for (let i = 0; i < 30 && state.queue.length; i++) state = processConstructionTick(state, context);
  assert.equal(state.queue.length, 0);
  assert.equal(state.provinces.metro.factorySlots.length, 3);
});
test('Military facilities, resources and neighboring supply expose effects without activating combat', () => {
  let state = build(createConstructionState(), 'town', 'NAVAL_PORT');
  for (const type of [
    'POWER_STATION',
    'SUPPLY_DEPOT',
    'FORTIFICATIONS',
    'AIRBASE',
    'RADAR_TOWER',
    'FLAK_BATTERY',
    'SYNTHETIC_PLANT',
  ] as const)
    state = build(state, 'metro', type);
  state = {
    ...state,
    provinces: {
      ...state.provinces,
      metro: { ...provinceState(state, context, 'metro'), deposits: ['steel'] },
    },
  };
  state = build(state, 'metro', 'HEAVY_SMELTER');
  const effects = provinceEffects(state, context, 'metro');
  assert.equal(effects.productionMultiplier, 1.2);
  assert.equal(effects.resourceMultiplier, 1.5);
  assert.equal(effects.aircraftCapacity, 200);
  assert.equal(effects.radarRange, 1);
  assert.equal(provinceEffects(state, context, 'rural').supplyBonus, 20);
  assert.equal(nationalEffects(state, 'GER').syntheticPlants, 1);
  assert.deepEqual(restoreConstruction(JSON.stringify(state), context), state);
  const corrupt = structuredClone(state);
  corrupt.provinces.metro.infrastructure = 9;
  assert.throws(() => restoreConstruction(JSON.stringify(corrupt), context));
});
test('Queued military/infrastructure levels cannot exceed their caps', () => {
  let state = createConstructionState();
  state = enqueueBuild(state, context, 'GER', 'metro', 'INFRASTRUCTURE').state;
  state = enqueueBuild(state, context, 'GER', 'metro', 'INFRASTRUCTURE').state;
  assert.equal(canConstruct(state, context, 'GER', 'metro', 'INFRASTRUCTURE').ok, false);
  for (let i = 0; i < 3; i++) state = enqueueBuild(state, context, 'GER', 'metro', 'RADAR_TOWER').state;
  assert.equal(canConstruct(state, context, 'GER', 'metro', 'RADAR_TOWER').ok, false);
});
