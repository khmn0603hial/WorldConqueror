import test from 'node:test';
import assert from 'node:assert/strict';
import { createConstructionState } from '../src/engine/construction/state.ts';
import { enqueueMaxBuild, cancelBuild } from '../src/engine/construction/queue.ts';
import { enqueueDemolition } from '../src/engine/construction/demolition-queue.ts';
import { processConstructionTick } from '../src/engine/construction/tick.ts';
import { canConstruct } from '../src/engine/construction/rules.ts';
import { restoreConstruction } from '../src/engine/construction/persistence.ts';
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
function filled() {
  let state = enqueueMaxBuild(createConstructionState(), context, 'GER', 'p', 'CIVILIAN_COMPLEX').state;
  for (let i = 0; i < 40; i++) state = processConstructionTick(state, context);
  return state;
}
test('Demolition waits in the shared queue; occupied capacity and effects remain until completion', () => {
  const original = filled(),
    target = original.provinces.p.factorySlots[0].id;
  let state = enqueueDemolition(original, context, 'GER', 'p', target).state;
  assert.equal(state.queue.length, 1);
  assert.equal(state.provinces.p.factorySlots.length, 6);
  assert.equal(canConstruct(state, context, 'GER', 'p', 'MILITARY_ARSENAL').ok, false);
  assert.equal(enqueueDemolition(state, context, 'GER', 'p', target).ok, false);
  state = processConstructionTick(state, context, 0.1);
  assert.ok(state.queue[0].investedIC > 0 && state.queue[0].investedIC < state.queue[0].totalCostIC);
  assert.equal(state.provinces.p.factorySlots.length, 6);
  assert.equal(state.nations.GER.steel, 0);
  const restored = restoreConstruction(JSON.stringify(state), context);
  assert.equal(restored.queue[0].targetId, target);
  state = processConstructionTick(restored, context);
  assert.equal(state.queue.length, 0);
  assert.equal(state.provinces.p.factorySlots.length, 5);
  assert.equal(state.nations.GER.steel, 40);
  assert.equal(canConstruct(state, context, 'GER', 'p', 'MILITARY_ARSENAL').ok, true);
  assert.equal(original.provinces.p.factorySlots.length, 6);
});
test('Canceling demolition keeps the building; lost targets are cleared without blocking the queue', () => {
  let state = filled(),
    target = state.provinces.p.factorySlots[0].id;
  state = enqueueDemolition(state, context, 'GER', 'p', target).state;
  state = processConstructionTick(state, context, 0.1);
  const canceled = cancelBuild(state, 'GER', state.queue[0].id);
  assert.equal(canceled.state.provinces.p.factorySlots.length, 6);
  assert.equal(canceled.state.nations.GER.steel, 0);
  assert.ok(canceled.state.nations.GER.creditIC > 0);
  state = demolishBuilding(state, context, 'GER', 'p', target).state;
  const steel = state.nations.GER.steel;
  state = processConstructionTick(state, context);
  assert.equal(state.queue.length, 0);
  assert.equal(state.nations.GER.steel, steel);
  assert.equal(
    enqueueDemolition(state, context, 'FRA', 'p', state.provinces.p.factorySlots[0].id).ok,
    false,
  );
});
