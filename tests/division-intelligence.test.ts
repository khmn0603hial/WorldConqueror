import test from 'node:test';
import assert from 'node:assert/strict';
import { canObserveDivision } from '../src/engine/division-intelligence.ts';
import { createConstructionState } from '../src/engine/construction/state.ts';
import { emptyArmy } from '../src/engine/army.ts';
import type { ProvinceProfile } from '../src/types/construction';

test('Unobserved foreign divisions stay hidden and radio upgrades reveal three more provinces', () => {
  const profiles = new Map<string, ProvinceProfile>();
  for (let i = 0; i <= 7; i++) {
    const id = String(i);
    profiles.set(id, {
      id,
      name: id,
      ownerId: i === 0 ? 'GER' : 'FRA',
      urbanTier: 'RURAL',
      isCoastal: false,
      neighborIds: [i - 1, i + 1].filter((next) => next >= 0 && next <= 7).map(String),
    });
  }
  const context = { profiles };
  const fresh = { ...createConstructionState(), army: emptyArmy() };
  const foreign = { nation: 'FRA', location: '4' };
  assert.equal(canObserveDivision(fresh, context, 'GER', foreign), false);
  const radio = {
    ...fresh,
    research: {
      GER: {
        slots: [],
        completed: [],
        unlockedTechLevel: { SUPPORT_EQ: 2 },
      },
    },
  };
  assert.equal(canObserveDivision(radio, context, 'GER', foreign), true);
  assert.equal(canObserveDivision(radio, context, 'GER', foreign, '5'), false);
  const allied = { ...fresh, army: { ...fresh.army, factions: { GER: ['GER', 'FRA'] } } };
  assert.equal(canObserveDivision(allied, context, 'GER', foreign, '7'), true);
});
