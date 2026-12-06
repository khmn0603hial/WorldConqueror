import test from 'node:test';
import assert from 'node:assert/strict';
import { restoreProduction } from '../src/engine/production-save.ts';
import type { ProductionState } from '../src/types/production.ts';

test('Old quality variants merge by model without losing equipment or line progress', () => {
  const old = {
    lines: [
      {
        id: 1,
        nationId: 'GER',
        equipmentType: 'ARMOR',
        quality: 'CHEAP',
        modelLevel: 2,
        progressIC: 3,
        efficiency: 0.5,
        assignedFactories: 1,
      },
    ],
    equipmentStockpile: { GER: { 'ARMOR:CHEAP': 9, 'ARMOR:ELITE': 4, 'ARMOR:STANDARD': 5 } },
    variantStockpile: { GER: { 'ARMOR:CHEAP:2': 6, 'ARMOR:ELITE:2': 4, 'ARMOR:STANDARD:3': 5 } },
  } as unknown as ProductionState;
  const restored = restoreProduction(old, new Set(['GER']))!;
  assert.deepEqual(restored.equipmentStockpile.GER, { ARMOR: 18 });
  assert.deepEqual(restored.variantStockpile?.GER, { 'ARMOR:2': 10, 'ARMOR:3': 5 });
  assert.equal(restored.lines[0].progressIC, 4);
  assert.equal(Object.hasOwn(restored.lines[0], 'quality'), false);
  assert.deepEqual(restoreProduction(restored, new Set(['GER'])), restored);
});
