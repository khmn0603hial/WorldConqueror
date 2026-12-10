import test from 'node:test';
import assert from 'node:assert/strict';
import { landTravelTicks, divisionSpeedKmh } from '../src/engine/division-speed.ts';
import { formationType } from '../src/engine/formation-stats.ts';
import { tankSpeedKmh, WEAPON_YEARS } from '../src/engine/equipment-models.ts';
import { createConstructionState } from '../src/engine/construction/state.ts';
import { recruit } from '../src/engine/army.ts';
import { basicFormation } from '../src/engine/recruitment.ts';
import type { ProvinceProfile } from '../src/types/construction.ts';

test('1936 armor is substantially faster and older tanks limit mixed formations', () => {
  const level = WEAPON_YEARS.indexOf(1936) + 1;
  assert.equal(tankSpeedKmh(level), 11);
  assert.ok(tankSpeedKmh(level) > tankSpeedKmh(level - 1) * 1.7);
  const p: ProvinceProfile = {
    id: 'A',
    ownerId: 'X',
    name: 'A',
    neighborIds: [],
    urbanTier: 'RURAL',
    isCoastal: false,
  };
  const state = recruit(
    createConstructionState(),
    { profiles: new Map([['A', p]]) },
    'X',
    'A',
    'armor',
    [],
  );
  const unit = state.army!.corps[0];
  unit.formation = { ...basicFormation(), type: 'armor', line: [{ weapon: 'ARMOR', level: level - 1 }] };
  const before = landTravelTicks(unit, 1, [179.75, 0], [-179.75, 0]);
  unit.formation.line[0].level = level;
  assert.equal(before, 2);
  assert.equal(landTravelTicks(unit, 1, [179.75, 0], [-179.75, 0]), 1);
  assert.equal(landTravelTicks(unit, 2, [179.75, 0], [-179.75, 0]), 2);
  unit.formation.line.push({ weapon: 'ARMOR', level: level - 1 });
  assert.equal(divisionSpeedKmh('mechanized', unit.formation.line), tankSpeedKmh(level - 1));
  unit.formation.line.push({ weapon: 'INFANTRY_EQ', level: 1 });
  assert.equal(formationType('infantry', unit.formation.line), 'mechanized');
  assert.equal(divisionSpeedKmh('armor', unit.formation.line), divisionSpeedKmh('infantry'));
  unit.formation.line.shift();
  assert.equal(formationType('infantry', unit.formation.line), 'mechanized');
});

test('Mobility follows actual battalions, while the 50 percent armor threshold sets the role', () => {
  const motor = { weapon: 'INFANTRY_EQ', level: 1, motorized: true } as const;
  const oldTank = { weapon: 'ARMOR', level: 1 } as const;
  const newTank = { weapon: 'ARMOR', level: 4 } as const;
  const foot = { weapon: 'INFANTRY_EQ', level: 1 } as const;
  assert.equal(formationType('motor', [motor, motor]), 'infantry');
  assert.equal(formationType('motor', [motor, motor, newTank]), 'mixed');
  assert.equal(formationType('infantry', [motor, newTank]), 'mechanized');
  assert.equal(formationType('infantry', [newTank]), 'mechanized');
  assert.equal(divisionSpeedKmh('infantry', [motor, motor, newTank]), 10);
  assert.equal(divisionSpeedKmh('mechanized', [motor, newTank]), 10);
  assert.equal(divisionSpeedKmh('motor', [motor, newTank, oldTank]), 5);
  assert.equal(divisionSpeedKmh('motor', [motor, newTank, foot]), 4);
});
