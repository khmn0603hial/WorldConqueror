import test from 'node:test';
import assert from 'node:assert/strict';
import { createConstructionState } from '../src/engine/construction/state.ts';
import { enqueueMaxBuild } from '../src/engine/construction/queue.ts';
import { processConstructionTick } from '../src/engine/construction/tick.ts';
import { demolishBuilding } from '../src/engine/construction/demolition.ts';
import type { ConstructionContext } from '../src/types/construction.ts';
const context: ConstructionContext = {
  profiles: new Map([
    [
      'p',
      {
        id: 'p',
        name: '도시',
        ownerId: 'GER',
        urbanTier: 'METROPOLIS',
        isCoastal: false,
        neighborIds: [],
      },
    ],
  ]),
};
test('Maximum reservations respect capacity, existing queue and facility level caps', () => {
  const initial = createConstructionState();
  const full = enqueueMaxBuild(initial, context, 'GER', 'p', 'CIVILIAN_COMPLEX');
  assert.ok(full.ok);
  assert.equal(full.state.queue.length, 6);
  assert.equal(initial.queue.length, 0);
  assert.equal(enqueueMaxBuild(full.state, context, 'GER', 'p', 'MILITARY_ARSENAL').ok, false);
  const infra = enqueueMaxBuild(full.state, context, 'GER', 'p', 'INFRASTRUCTURE');
  assert.equal(infra.state.queue.filter((j) => j.buildingType === 'INFRASTRUCTURE').length, 2);
  const power = enqueueMaxBuild(initial, context, 'GER', 'p', 'POWER_STATION');
  assert.equal(power.state.queue.length, 1);
  assert.equal(enqueueMaxBuild(initial, context, 'FRA', 'p', 'CIVILIAN_COMPLEX').ok, false);
});
test('Manual demolition removes the selected factory and updates salvage, employment and construction output', () => {
  let state = enqueueMaxBuild(createConstructionState(), context, 'GER', 'p', 'CIVILIAN_COMPLEX').state;
  for (let i = 0; i < 40; i++) state = processConstructionTick(state, context);
  const original = JSON.stringify(state),
    id = state.provinces.p.factorySlots[2].id;
  const result = demolishBuilding(state, context, 'GER', 'p', id);
  assert.ok(result.ok);
  assert.equal(JSON.stringify(state), original);
  assert.equal(result.state.provinces.p.factorySlots.length, 5);
  assert.ok(!result.state.provinces.p.factorySlots.some((f) => f.id === id));
  assert.equal(result.state.nations.GER.steel, 40);
  assert.equal(result.state.nations.GER.buildingCounts.CIVILIAN_COMPLEX, 5);
  assert.equal(demolishBuilding(state, context, 'FRA', 'p', id).ok, false);
  assert.equal(demolishBuilding(result.state, context, 'GER', 'p', id).ok, false);
});
test('Facility demolition lowers one level; infrastructure removal enforces physical capacity', () => {
  let state = createConstructionState();
  state = {
    ...state,
    provinces: {
      p: {
        id: 'p',
        infrastructure: 1,
        factorySlots: [],
        deposits: [],
        unrestRisk: 0,
        works: { FORTIFICATIONS: 2, FLAK_BATTERY: 0, AIRBASE: 0, RADAR_TOWER: 0, NAVAL_PORT: 0 },
      },
    },
  };
  assert.equal(demolishBuilding(state, context, 'GER', 'p', 'INFRASTRUCTURE').ok, false);
  const result = demolishBuilding(state, context, 'GER', 'p', 'FORTIFICATIONS');
  assert.equal(result.state.provinces.p.works.FORTIFICATIONS, 1);
  assert.equal(state.provinces.p.works.FORTIFICATIONS, 2);
});
