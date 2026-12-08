import assert from 'node:assert/strict';
import test from 'node:test';
import { createConstructionState } from '../src/engine/construction/state.ts';
import { emptyArmy } from '../src/engine/army.ts';
import { finishPeace } from '../src/engine/peace.ts';
import { subjectParent, subjectTrade } from '../src/data/subjects.ts';
import { colonialLaws, occupationTick, setColonialLaw } from '../src/engine/occupation.ts';
import { newResourceNation } from '../src/engine/resource-setup.ts';
import type { ConstructionContext } from '../src/types/construction.ts';

const ctx = {
  profiles: new Map([
    ['p', { id: 'p', ownerId: 'POL' }],
    ['q', { id: 'q', ownerId: 'POL' }],
  ]),
  politicalStates: [
    { id: 'capital', ownerId: 'POL', coreCountryIds: ['POL'], provinceIds: ['p'] },
    { id: 'outer', ownerId: 'POL', coreCountryIds: ['POL'], provinceIds: ['q'] },
  ],
} as unknown as ConstructionContext;

test('Peace creates a living subject, reserves its seat and annexes other demands', () => {
  const army = emptyArmy();
  army.peace = [{ winner: 'SOV', loser: 'POL', puppet: 'SOV', puppetSeat: 'capital' }];
  army.control = { p: 'SOV', q: 'SOV' };
  army.defeated = ['POL'];
  const resources = {
    version: 1 as const,
    nextId: 1,
    deals: [],
    nations: { SOV: newResourceNation(), POL: newResourceNation() },
  };
  const settled = finishPeace({ ...createConstructionState(), army, resources }, ctx, 'POL', [
    'capital',
    'outer',
  ]);
  assert.equal(subjectParent('POL', settled.army), 'SOV');
  assert.equal(subjectTrade('POL', 'SOV', settled.army), true);
  assert.equal(settled.army?.annexed?.p, undefined);
  assert.equal(settled.army?.annexed?.q, 'SOV');
  assert.equal(settled.army?.defeated?.includes('POL'), false);
  assert.ok(settled.resources?.nations.POL.transitAllies.includes('SOV'));
});

test('Strict colonial law uses more rifles and reduces resistance when supplied', () => {
  const army = emptyArmy();
  army.annexed = { q: 'SOV' };
  army.control = { q: 'SOV' };
  const initial = {
    ...createConstructionState(),
    army,
    tick: 4,
    production: { nextId: 1, lines: [], equipmentStockpile: { SOV: { INFANTRY_EQ: 30 } } },
  };
  const lenient = occupationTick(setColonialLaw(initial, 'SOV', 'lenient'), ctx);
  const strict = occupationTick(setColonialLaw(initial, 'SOV', 'strict'), ctx);
  assert.equal(lenient.army?.occupation?.['SOV:outer'].resistance, 20 + colonialLaws.lenient.change);
  assert.equal(strict.army?.occupation?.['SOV:outer'].resistance, 20 + colonialLaws.strict.change);
  assert.equal(lenient.production?.equipmentStockpile.SOV.INFANTRY_EQ, 29);
  assert.equal(strict.production?.equipmentStockpile.SOV.INFANTRY_EQ, 24);
});
