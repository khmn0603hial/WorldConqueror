import test from 'node:test';
import assert from 'node:assert/strict';
import { createConstructionState } from '../src/engine/construction/state.ts';
import { emptyArmy } from '../src/engine/army.ts';
import { relocateCapitals } from '../src/engine/capitals.ts';
import { occupationEfficiency } from '../src/engine/occupation.ts';
import { nationResearch } from '../src/engine/research.ts';
import { divisionSpeedKmh } from '../src/engine/division-speed.ts';
import type { ProvinceProfile } from '../src/types/construction.ts';

test('Occupied industry scales linearly and a relocated capital survives liberation', () => {
  const profile = (id: string, victoryPoints: number): ProvinceProfile => ({
    id,
    name: id,
    victoryPoints,
    ownerId: 'FRA',
    urbanTier: 'METROPOLIS',
    neighborIds: [],
    isCoastal: false,
    homeland: true,
  });
  const context = {
    profiles: new Map([
      ['paris', profile('paris', 5)],
      ['lyon', profile('lyon', 3)],
    ]),
  };
  const army = {
    ...emptyArmy(),
    control: { paris: 'GER' },
    occupation: { 'GER:ile': { resistance: 100, supplied: 0 } },
  };
  const s = { ...createConstructionState(), army };
  assert.equal(occupationEfficiency(s, 'paris', 'GER', 'ile'), 0);
  assert.equal(occupationEfficiency(s, 'paris', 'GER', 'ile', ['GER']), 1);
  const next = relocateCapitals(s, context);
  assert.equal(next.army?.capitals?.FRA, 'lyon');
  assert.equal(
    relocateCapitals({ ...next, army: { ...next.army!, control: {} } }, context).army?.capitals?.FRA,
    'lyon',
  );
});

test('National research slot sizes and motor artillery pace are applied', () => {
  const s = createConstructionState();
  assert.deepEqual(
    ['GER', 'GBR', 'FRA', 'USA', 'SOV'].map((id) => nationResearch(s, id).slots.length),
    [4, 5, 4, 6, 3],
  );
  const line = [
    { weapon: 'INFANTRY_EQ', level: 1, motorized: true },
    { weapon: 'ARTILLERY', level: 1, motorized: true },
  ] as const;
  assert.equal(divisionSpeedKmh('motor', [...line]), 10);
  assert.equal(divisionSpeedKmh('motor', [...line, { weapon: 'ARTILLERY', level: 1 }]), 4);
});
