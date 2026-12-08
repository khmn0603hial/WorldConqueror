import { newResourceNation } from '../src/engine/resource-setup.ts';
import { canConstruct } from '../src/engine/construction/rules.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import type { ConstructionContext, ProvinceProfile } from '../src/types/construction.ts';
import { createConstructionState } from '../src/engine/construction/state.ts';
import { recruit } from '../src/engine/army.ts';
import { supplyTick, supplyField, reinforcementRate, unitSupply } from '../src/engine/supply.ts';
import { queueRail, edgeKey } from '../src/engine/railway.ts';
function profile(id: string, links: string[], extra: Partial<ProvinceProfile> = {}): ProvinceProfile {
  return {
    id,
    name: id,
    ownerId: 'A',
    urbanTier: 'RURAL',
    isCoastal: false,
    stateId: id,
    neighborIds: links,
    ...extra,
  };
}
test('Rail shipments travel before delivering, feed two adjacent provinces, and stop when their line is cut', () => {
  const profiles = [
    profile('capital', ['middle', 'loop'], { victoryPoints: 5 }),
    profile('middle', ['capital', 'hub']),
    profile('loop', ['capital', 'hub']),
    profile('hub', ['middle', 'loop', 'field'], { urbanTier: 'METROPOLIS', stateId: 'front' }),
    profile('field', ['hub', 'outpost'], { stateId: 'front' }),
    profile('outpost', ['field']),
  ];
  const c: ConstructionContext = { profiles: new Map(profiles.map((p) => [p.id, p])) };
  const original = recruit(createConstructionState(), c, 'A', 'field', 'infantry', []);
  let s = supplyTick(original, c);
  assert.equal(s.supply?.deliveries.hub.stock, 0);
  s = supplyTick(s, c);
  assert.equal(s.supply?.deliveries.hub.stock, 50);
  assert.equal(supplyField(s, c).get('outpost'), 100);
  assert.equal(reinforcementRate(s, c, s.army!.corps[0]), 0.5);
  const isolated = supplyTick({ ...s, army: { ...s.army!, control: { middle: 'B' } } }, c);
  assert.equal(isolated.supply?.deliveries.hub, undefined);
  assert.equal(unitSupply(isolated, c, isolated.army!.corps[0]), 0);
  let repair = queueRail(s, c, 'A', ['capital', 'loop', 'hub']);
  for (let i = 0; i < 8; i++) repair = supplyTick(repair, c);
  assert.ok(repair.supply?.rails[edgeKey('loop', 'hub')]);
  repair = { ...repair, army: { ...repair.army!, control: { middle: 'B' } } };
  repair = supplyTick(supplyTick(repair, c), c);
  assert.equal(repair.supply?.deliveries.hub.stock, 50);
});
test('Expeditionary logistics may build and use supply infrastructure with transit permission', () => {
  const profiles = [
    profile('home', ['foreign'], { victoryPoints: 5 }),
    profile('foreign', ['home'], { ownerId: 'B', urbanTier: 'METROPOLIS' }),
  ];
  const c: ConstructionContext = { profiles: new Map(profiles.map((p) => [p.id, p])) };
  const source = createConstructionState();
  const own = recruit(source, c, 'A', 'home', 'infantry', []);
  own.army!.corps[0].location = 'foreign';
  assert.equal(queueRail(own, c, 'A', ['home', 'foreign']), own);
  const granted = {
    ...own,
    resources: {
      version: 1 as const,
      nextId: 1,
      deals: [],
      nations: { A: { ...newResourceNation(), transitAllies: ['B'] } },
    },
  };
  assert.ok(canConstruct(granted, c, 'A', 'foreign', 'SUPPLY_DEPOT').ok);
  assert.equal(canConstruct(granted, c, 'A', 'foreign', 'CIVILIAN_COMPLEX').ok, false);
  let state = queueRail(granted, c, 'A', ['home', 'foreign']);
  for (let i = 0; i < 4; i++) state = supplyTick(state, c);
  assert.equal(state.supply?.deliveries.foreign.stock, 50);
  assert.equal(unitSupply(state, c, state.army!.corps[0]), 100);
});
