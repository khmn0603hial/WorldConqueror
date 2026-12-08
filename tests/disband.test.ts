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
      nations: { X: { ...newResourceNation(), militaryManpower: 400 } },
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
  assert.equal(after.resources!.nations.X.militaryManpower, 200);
  assert.equal(disbandDivisions(after, 'X', new Set([1])), after);
});
