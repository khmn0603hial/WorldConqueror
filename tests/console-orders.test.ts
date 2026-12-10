import assert from 'node:assert/strict';
import test from 'node:test';
import { grantLatestEquipment, unlockAllResearch } from '../src/engine/console-cheats.ts';
import { createConstructionState } from '../src/engine/construction/state.ts';
import { techLevel } from '../src/engine/research.ts';
import { operationTarget } from '../src/engine/operation-stance.ts';
import type { Corps } from '../src/types/army.ts';
import type { ProvinceProfile } from '../src/types/construction.ts';

test('Console grants only the latest unlocked model per weapon family', () => {
  const original = createConstructionState();
  const unlocked = unlockAllResearch(original, 'GER');
  assert.equal(techLevel(unlocked, 'GER', 'ARMOR'), 10);
  const next = grantLatestEquipment(unlocked, 'GER');
  assert.deepEqual(next.production?.variantStockpile?.GER, {
    'INFANTRY_EQ:10': 100000,
    'ARTILLERY:10': 30000,
    'ARMOR:10': 5000,
    'FIGHTER:10': 500,
    'BOMBER:10': 100,
  });
  assert.equal(original.production, undefined);
});

test('Aggressive orders attack out of plan while cautious orders decline a superior defender', () => {
  const home = {
    id: 'home',
    ownerId: 'X',
    neighborIds: ['target'],
    urbanTier: 'RURAL',
  } as ProvinceProfile;
  const target = {
    id: 'target',
    ownerId: 'Y',
    neighborIds: ['home'],
    urbanTier: 'RURAL',
  } as ProvinceProfile;
  const c = {
    profiles: new Map([
      ['home', home],
      ['target', target],
    ]),
  };
  const s = createConstructionState();
  const unit = { nation: 'X', location: 'home', org: 20, strength: 40, support: [] } as Corps;
  const enemy = { nation: 'Y', location: 'target', org: 100, strength: 100, support: [] } as Corps;
  const defenders = new Map([['target', [enemy]]]);
  assert.equal(
    operationTarget(s, c, unit, 'Y', 'aggressive', [], undefined, defenders, 'home'),
    'target',
  );
  assert.equal(
    operationTarget(s, c, unit, 'Y', 'cautious', [], undefined, defenders, 'home'),
    undefined,
  );
});
