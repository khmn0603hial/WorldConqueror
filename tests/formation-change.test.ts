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

test('Saving updates deployed divisions by template ID and blocks deleting a template in use', () => {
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
  s = recruit(s, { profiles: new Map([[home.id, home]]) }, 'A', 'home', 'infantry', []);
  s.army!.formations = { A: [a, b] };
  s.army!.corps[0].formation = a;
  s.army!.corps[1].formation = b;
  s.army!.corps[0].org = 47;
  const line = [
    ...a.line,
    { weapon: 'ARMOR' as const, level: 1 },
    { weapon: 'ARMOR' as const, level: 1 },
  ];
  s = saveFormation(s, 'A', { ...a, line });
  assert.deepEqual(
    s.army?.formations?.A.map((f) => [f.id, f.name, f.type]),
    [
      [1, '보병사단 1', 'mechanized'],
      [2, '보병사단 2', 'infantry'],
    ],
  );
  const [updated, untouched] = s.army!.corps;
  assert.deepEqual(updated.formation, s.army!.formations!.A[0]);
  assert.equal(updated.type, 'mechanized');
  assert.equal(updated.org, 47);
  assert.deepEqual(updated.equipment, { 'INFANTRY_EQ:1': 20, 'ARMOR:1': 0 });
  assert.equal(updated.personnel, 200000 / 2800);
  assert.equal(updated.location, home.id);
  assert.deepEqual(untouched.formation, b);
  assert.equal(saveFormation(s, 'A', { ...a, id: 99 }), s);
  assert.equal(deleteFormation(s, 'A', a.id), s);
  const unused = saveFormation(s, 'A', { ...b, id: 0, name: 'Unused' });
  assert.equal(unused.army?.formations?.A.length, 3);
  const unusedId = unused.army!.formations!.A.find((f) => f.name === 'Unused')!.id;
  assert.deepEqual(deleteFormation(unused, 'A', unusedId).army?.formations?.A, [
    s.army!.formations!.A[0],
    b,
  ]);
  assert.deepEqual(s.army?.corps[0].formation, updated.formation);
});

test('Downsizing a deployed template returns excess weapons and drafted personnel', () => {
  const home: ProvinceProfile = {
    id: 'A',
    name: 'A',
    ownerId: 'A',
    urbanTier: 'RURAL',
    isCoastal: false,
    neighborIds: [],
  };
  const c: ConstructionContext = { profiles: new Map([[home.id, home]]) };
  const s = recruit(createConstructionState(), c, 'A', home.id, 'infantry', []);
  const form = {
    ...basicFormation(),
    id: 2,
    line: [...basicFormation().line, ...basicFormation().line],
  };
  const unit = s.army!.corps[0];
  unit.formation = form;
  unit.manpowerReserved = true;
  unit.personnel = 75;
  unit.equipment = { 'INFANTRY_EQ:1': 30 };
  s.army!.formations = { A: [form] };
  s.resources = {
    version: 1,
    deals: [],
    nextId: 1,
    nations: { A: { ...newResourceNation(), militaryManpower: 3000 } },
  };
  const next = saveFormation(s, 'A', { ...form, line: basicFormation().line });
  assert.deepEqual(next.army?.corps[0].equipment, { 'INFANTRY_EQ:1': 20 });
  assert.equal(next.army?.corps[0].personnel, 100);
  assert.equal(next.production?.variantStockpile?.A['INFANTRY_EQ:1'], 10);
  assert.equal(next.resources?.nations.A.militaryManpower, 2000);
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
    resourceGeography: { provinces: [], population: { A: 500000 } },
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
    nations: { A: { ...newResourceNation(), militaryManpower: 2000 } },
  };
  initial.production = {
    nextId: 1,
    lines: [],
    equipmentStockpile: { A: { INFANTRY_EQ: 40 } },
    variantStockpile: { A: { 'INFANTRY_EQ:1': 40 } },
  };
  const ids = new Set([u.id]);
  const unequipped = changeDivisionFormation(initial, c, 'A', ids, newer.id).state;
  assert.equal(unequipped.army?.corps[0].strength, 0);
  assert.deepEqual(unequipped.army?.corps[0].equipment, { 'INFANTRY_EQ:2': 0 });
  initial.production.variantStockpile!.A = { 'INFANTRY_EQ:2': 40 };
  initial.army!.corps[0].personnel = 1;
  const reserve = (population: number) => ({
    ...c,
    resourceGeography: { ...c.resourceGeography!, population: { A: population } },
  });
  assert.match(changeDivisionFormation(initial, reserve(134000), 'A', ids, newer.id).reason ?? '', /1%/);
  const minimum = changeDivisionFormation(initial, reserve(135000), 'A', ids, newer.id).state;
  assert.equal(minimum.army?.corps[0].personnel, 1.125);
  initial.army!.corps[0].personnel = 100;
  const { state } = changeDivisionFormation(initial, c, 'A', ids, newer.id);
  assert.equal(state.army?.corps[0].type, 'infantry');
  assert.equal(state.army?.corps[0].equipment?.['INFANTRY_EQ:2'], 40);
  assert.equal(state.production?.variantStockpile?.A['INFANTRY_EQ:1'], 20);
  assert.deepEqual(manpowerBalance(state, c, 'A'), {
    civilian: 492500,
    inService: 4000,
    available: 3500,
  });
});
