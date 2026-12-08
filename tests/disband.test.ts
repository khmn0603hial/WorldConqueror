import { reinforceDivisions } from '../src/engine/reinforcement.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import { disbandDivisions } from '../src/engine/disband.ts';
import { recruit } from '../src/engine/army.ts';
import { createConstructionState } from '../src/engine/construction/state.ts';
import { newResourceNation } from '../src/engine/resource-setup.ts';
import type { ConstructionState } from '../src/types/construction.ts';
test('Disbanding returns only surviving equipment and reserved personnel, once', () => {
  const s0: ConstructionState = {
    ...createConstructionState(),
    resources: {
      version: 1,
      nextId: 1,
      deals: [],
      nations: { X: { ...newResourceNation(), militaryManpower: 2000 } },
    },
  };
  const s = recruit(
    s0,
    {
      profiles: new Map([
        [
          'P',
          { id: 'P', ownerId: 'X', name: 'P', urbanTier: 'RURAL', isCoastal: false, neighborIds: [] },
        ],
      ]),
    },
    'X',
    'P',
    'infantry',
    [],
  );
  Object.assign(s.army!.corps[0], { strength: 50, manpowerReserved: true });
  const after = disbandDivisions(s, 'X', new Set([1]));
  assert.equal(after.army!.corps.length, 0);
  assert.equal(after.production!.variantStockpile!.X['INFANTRY_EQ:1'], 10);
  assert.equal(after.production!.equipmentStockpile.X.INFANTRY_EQ, 10);
  assert.equal(after.resources!.nations.X.militaryManpower, 1000);
  assert.equal(disbandDivisions(after, 'X', new Set([1])), after);
});

test('Reinforcements consume only the required equipment model', () => {
  const u = {
    id: 1,
    nation: 'X',
    location: 'P',
    type: 'infantry' as const,
    support: [],
    org: 50,
    strength: 50,
    commander: {
      attack: 1,
      defense: 1,
      maneuver: 1,
      logistics: 1,
      loyalty: 80,
      faction: '',
      traits: [],
      victories: 0,
    },
  };
  const s: ConstructionState = {
    ...createConstructionState(),
    army: { corps: [u], control: {}, mobilized: [], next: 2 },
    production: {
      nextId: 1,
      lines: [],
      equipmentStockpile: { X: { INFANTRY_EQ: 25 } },
      variantStockpile: { X: { 'INFANTRY_EQ:1': 5, 'INFANTRY_EQ:2': 20 } },
    },
  };
  const next = reinforceDivisions(s);
  assert.equal(next.army!.corps[0].strength, 75);
  assert.equal(next.production!.equipmentStockpile.X.INFANTRY_EQ, 20);
  assert.equal(next.production!.variantStockpile!.X['INFANTRY_EQ:2'], 20);
  assert.equal(reinforceDivisions(next), next);
  assert.equal(s.army!.corps[0].strength, 50);
});
