import test from 'node:test';
import assert from 'node:assert/strict';
import { createConstructionState, provinceState } from '../src/engine/construction/state.ts';
import { restoreConstruction } from '../src/engine/construction/persistence.ts';
import type { ConstructionContext } from '../src/types/construction.ts';
const context: ConstructionContext = {
  provinceAliases: { retired: 'a' },
  profiles: new Map(
    ['a', 'b'].map((id) => [
      id,
      {
        id,
        name: id,
        ownerId: 'GER',
        urbanTier: 'RURAL',
        neighborIds: id === 'a' ? ['b'] : ['a'],
        isCoastal: false,
      },
    ]),
  ),
};
test('Retired map IDs preserve factories and retarget pending demolition after capacity overflow', () => {
  const state = createConstructionState();
  state.tick = 5;
  state.nextId = 100;
  state.factoryEconomyVersion = 1;
  const a = { ...provinceState(state, context, 'a'), infrastructure: 5 };
  const retired = { ...provinceState(state, context, 'a'), id: 'retired', infrastructure: 5 };
  const types = [
    'CIVILIAN_COMPLEX',
    'POWER_STATION',
    'SUPPLY_DEPOT',
    'CIVILIAN_COMPLEX',
    'POWER_STATION',
    'MILITARY_ARSENAL',
  ] as const;
  const factories = types.map((type, i) => ({
    id: `factory-job-${i + 1}`,
    type,
    costIC: 100,
    completedAt: 1,
  }));
  a.factorySlots = factories.slice(0, 3);
  retired.factorySlots = factories.slice(3);
  a.works.FORTIFICATIONS = 2;
  retired.works.FORTIFICATIONS = 4;
  state.provinces = { a, retired };
  state.nations.GER = {
    creditIC: 7,
    steel: 99,
    unemployment: 10,
    buildingCounts: {
      CIVILIAN_COMPLEX: 2,
      MILITARY_ARSENAL: 1,
      POWER_STATION: 2,
      SUPPLY_DEPOT: 1,
      FARM: 0,
      SHIPYARD: 0,
      HEAVY_SMELTER: 0,
      SYNTHETIC_PLANT: 0,
    },
  };
  state.queue = [
    {
      id: 'job-50',
      nationId: 'GER',
      provinceId: 'retired',
      buildingType: 'POWER_STATION',
      operation: 'demolish',
      targetId: 'factory-job-5',
      totalCostIC: 20,
      investedIC: 3,
    },
  ];
  const restored = restoreConstruction(JSON.stringify(state), context);
  assert.equal(restored.tick, 5);
  assert.equal(restored.provinces.retired, undefined);
  assert.equal(Object.values(restored.provinces).flatMap((p) => p.factorySlots).length, 6);
  assert.equal(restored.queue[0].provinceId, 'b');
  assert.equal(restored.queue[0].investedIC, 3);
  assert.equal(restored.provinces.a.works.FORTIFICATIONS, 4);
  assert.equal(restored.nations.GER.steel, 99);
  assert.deepEqual(restored.nations.GER.buildingCounts, state.nations.GER.buildingCounts);
});
