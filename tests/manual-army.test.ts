import assert from 'node:assert/strict';
import test from 'node:test';
import { manualOrder } from '../src/engine/manual-movement.ts';
import { recruit, resolveCombatTick } from '../src/engine/army.ts';
import {
  basicFormation,
  enqueueTraining,
  trainingTick,
  deployTraining,
  saveFormation,
} from '../src/engine/recruitment.ts';
import { createConstructionState } from '../src/engine/construction/state.ts';
import { newResourceNation } from '../src/engine/resource-setup.ts';
import type {
  ConstructionState,
  ConstructionContext,
  ProvinceProfile,
} from '../src/types/construction.ts';
const make = (
  id: string,
  ownerId: string,
  neighborIds: string[],
  mountain = false,
): ProvinceProfile => ({
  id,
  name: id,
  ownerId,
  neighborIds,
  mountain,
  isCoastal: false,
  urbanTier: 'RURAL',
});
const profiles = [
  make('A', 'X', ['B', 'C']),
  make('B', 'X', ['A', 'D'], true),
  make('C', 'X', ['A', 'D']),
  make('D', 'X', ['B', 'C', 'E']),
  make('E', 'Y', ['D', 'F']),
  make('F', 'Z', ['E']),
];
const ctx: ConstructionContext = {
  profiles: new Map(profiles.map((p) => [p.id, p])),
  resourceGeography: { population: { X: 500000 }, provinces: {}, landBorders: {} },
};
function setup() {
  let s: ConstructionState = {
    ...createConstructionState(),
    resources: {
      version: 1,
      nextId: 1,
      deals: [],
      nations: { X: { ...newResourceNation(), atWarWith: ['Y'] }, Y: newResourceNation() },
    },
  };
  return recruit(s, ctx, 'X', 'A', 'infantry', []);
}
test('Manual waypoint orders use fastest allowed path, preserve progress and can cancel in place', () => {
  let s = setup();
  const ids = new Set([1]);
  assert.equal(manualOrder(s, ctx, 'X', ids, 'F', false), s);
  s = manualOrder(s, ctx, 'X', ids, 'D', false);
  assert.deepEqual(s.army!.corps[0].march!.path, ['C', 'D']);
  s = resolveCombatTick(s, ctx);
  s = manualOrder(s, ctx, 'X', ids, 'E', true);
  assert.deepEqual(s.army!.corps[0].march, { path: ['C', 'D', 'E'], elapsed: 1 });
  for (let i = 0; i < 5; i++) s = resolveCombatTick(s, ctx);
  assert.equal(s.army!.corps[0].location, 'D');
  s = recruit(s, ctx, 'Y', 'E', 'infantry', []);
  for (let i = 0; i < 3; i++) s = resolveCombatTick(s, ctx);
  assert.equal(s.army!.corps[0].target, 'E');
  assert.equal(s.army!.corps[0].location, 'D');
  assert.equal(s.army!.corps[0].march!.elapsed, 3);
  s = manualOrder(s, ctx, 'X', ids, 'D', false);
  assert.equal(s.army!.corps[0].march, undefined);
  assert.equal(s.army!.corps[0].target, undefined);
});
test('Training waits for the specified equipment model and snapshots its formation on early deployment', () => {
  let s = setup();
  const f = basicFormation();
  s = saveFormation(s, 'X', f);
  s = enqueueTraining(s, ctx, 'X', 'A', f);
  s.production = {
    nextId: 1,
    lines: [],
    equipmentStockpile: { X: { INFANTRY_EQ: 30 } },
    variantStockpile: { X: { 'INFANTRY_EQ:2': 30 } },
  };
  assert.equal(trainingTick(s, ctx).army!.training![0].progress, 0);
  s.production.equipmentStockpile.X.INFANTRY_EQ = 50;
  for (let i = 0; i < 12; i++) s = trainingTick(s, ctx);
  const j = s.army!.training![0];
  assert.equal(j.progress, 30);
  assert.equal(s.production!.equipmentStockpile.X.INFANTRY_EQ, 30);
  s = deployTraining(s, ctx, 'X', j.id);
  assert.equal(s.army!.training!.length, 0);
  assert.equal(s.army!.corps.at(-1)?.org, 30);
  assert.equal(s.army!.corps.at(-1)?.formation?.line[0].level, 1);
});
