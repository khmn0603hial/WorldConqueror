import test from 'node:test';
import assert from 'node:assert/strict';
import { createConstructionState } from '../src/engine/construction/state.ts';
import {
  basicFormation,
  deleteFormation,
  registerStartingFormations,
  saveFormation,
} from '../src/engine/recruitment.ts';
import { changeDivisionFormation } from '../src/engine/formation-change.ts';
import { newResourceNation } from '../src/engine/resource-setup.ts';
import { manpowerBalance } from '../src/engine/manpower.ts';
import { emptyArmy, recruit } from '../src/engine/army.ts';
import type { ConstructionContext, ProvinceProfile } from '../src/types/construction.ts';

test('Saving and deleting an edited template affect only the exact catalog ID', () => {
  const a = { ...basicFormation(), id: 1, name: '보병사단 1' };
  const b = { ...basicFormation(), id: 2, name: '보병사단 2' };
  const initial = createConstructionState();
  const home: ProvinceProfile = {
    id: 'home',
    name: 'Home',
    ownerId: 'A',
    isCoastal: false,
    urbanTier: 'RURAL',
    neighborIds: [],
  };
  let s = recruit(initial, { profiles: new Map([[home.id, home]]) }, 'A', 'home', 'infantry', []);
  s.army!.formations = { A: [a, b] };
  s.army!.corps[0].formation = a;
  const line = [
    ...a.line,
    { weapon: 'ARMOR' as const, level: 1 },
    { weapon: 'ARMOR' as const, level: 1 },
  ];
  s = saveFormation(s, 'A', { ...a, line });
  assert.deepEqual(
    s.army?.formations?.A.map((f) => [f.id, f.name, f.type]),
    [
      [1, '보병사단 1', 'armor'],
      [2, '보병사단 2', 'infantry'],
    ],
  );
  assert.equal(saveFormation(s, 'A', { ...a, id: 99 }), s);
  s = deleteFormation(s, 'A', a.id);
  assert.deepEqual(s.army?.formations?.A, [b]);
  assert.deepEqual(s.army?.corps[0].formation, a);
});

test('Changing a division uses exact equipment models and recruitable personnel atomically', () => {
  const p: ProvinceProfile = {
    id: 'home',
    name: 'Home',
    ownerId: 'A',
    isCoastal: false,
    urbanTier: 'RURAL',
    neighborIds: [],
  };
  const c: ConstructionContext = {
    profiles: new Map([[p.id, p]]),
    resourceGeography: { provinces: [], population: { A: 100000 } },
  };
  const initial = recruit(
    { ...createConstructionState(), army: emptyArmy() },
    c,
    'A',
    'home',
    'infantry',
    [],
  );
  const u = initial.army!.corps[0];
  u.formation = basicFormation();
  u.manpowerReserved = true;
  initial.army = registerStartingFormations(initial.army!);
  const newer = {
    ...basicFormation(),
    id: initial.army.next++,
    name: 'Motor',
    type: 'motor' as const,
    line: [
      { weapon: 'INFANTRY_EQ' as const, level: 2 },
      { weapon: 'INFANTRY_EQ' as const, level: 2 },
    ],
  };
  initial.army.formations!.A.push(newer);
  initial.resources = {
    version: 1,
    deals: [],
    nextId: 1,
    nations: { A: { ...newResourceNation(), militaryManpower: 400 } },
  };
  initial.production = {
    nextId: 1,
    lines: [],
    equipmentStockpile: { A: { INFANTRY_EQ: 40 } },
    variantStockpile: { A: { 'INFANTRY_EQ:1': 40 } },
  };
  const ids = new Set([u.id]);
  assert.equal(changeDivisionFormation(initial, c, 'A', ids, newer.id).state, initial);
  initial.production.variantStockpile!.A = { 'INFANTRY_EQ:2': 40 };
  const short = { ...c, resourceGeography: { ...c.resourceGeography!, population: { A: 50000 } } };
  assert.equal(changeDivisionFormation(initial, short, 'A', ids, newer.id).state, initial);
  const { state } = changeDivisionFormation(initial, c, 'A', ids, newer.id);
  assert.equal(state.army?.corps[0].type, 'motor');
  assert.equal(state.army?.corps[0].equipment?.['INFANTRY_EQ:2'], 40);
  assert.equal(state.production?.variantStockpile?.A['INFANTRY_EQ:1'], 20);
  assert.deepEqual(manpowerBalance(state, c, 'A'), { civilian: 98500, inService: 800, available: 700 });
});
