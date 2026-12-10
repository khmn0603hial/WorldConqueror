import { processConstructionTick } from '../src/engine/construction/tick.ts';
import { newResourceNation } from '../src/engine/resource-setup.ts';
import { canConstruct } from '../src/engine/construction/rules.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import type { ConstructionContext, ProvinceProfile } from '../src/types/construction.ts';
import { createConstructionState, provinceState } from '../src/engine/construction/state.ts';
import { recruit } from '../src/engine/army.ts';
import {
  supplyTick,
  supplyField,
  averageSupply,
  reinforcementRate,
  unitSupply,
  unitStock,
} from '../src/engine/supply.ts';
import { queueRail, edgeKey } from '../src/engine/railway.ts';
import { setSeaSupplyRoute } from '../src/engine/sea-supply.ts';
import { supplyReach } from '../src/engine/supply-reach.ts';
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
test('Cached land coverage updates when transit becomes hostile or control changes', () => {
  const profiles = [profile('home', ['foreign']), profile('foreign', ['home'], { ownerId: 'B' })];
  const context: ConstructionContext = { profiles: new Map(profiles.map((p) => [p.id, p])) };
  const initial = recruit(createConstructionState(), context, 'A', 'home', 'infantry', []);
  const nation = { ...newResourceNation(), transitAllies: ['B'] };
  const friendly = {
    ...initial,
    resources: { version: 1 as const, nextId: 1, deals: [], nations: { A: nation } },
  };
  assert.deepEqual(
    supplyReach(friendly, context)('A', 'home').map((p) => p.id),
    ['home', 'foreign'],
  );
  const hostile = {
    ...friendly,
    resources: { ...friendly.resources, nations: { A: { ...nation, atWarWith: ['B'] } } },
  };
  assert.deepEqual(
    supplyReach(hostile, context)('A', 'home').map((p) => p.id),
    ['home'],
  );
  const reclaimed = { ...hostile, army: { ...hostile.army!, control: { foreign: 'A' } } };
  assert.deepEqual(
    supplyReach(reclaimed, context)('A', 'home').map((p) => p.id),
    ['home', 'foreign'],
  );
});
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
  assert.equal(unitSupply(isolated, c, isolated.army!.corps[0]), 97);
  assert.equal(reinforcementRate(isolated, c, isolated.army!.corps[0]), 0);
  let repair = queueRail(s, c, 'A', ['capital', 'loop', 'hub']);
  assert.equal(repair.queue.at(-1)?.operation, 'rail');
  for (let i = 0; i < 8; i++) repair = supplyTick(processConstructionTick(repair, c), c);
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
  for (let i = 0; i < 4; i++) state = supplyTick(processConstructionTick(state, c), c);
  assert.equal(state.supply?.deliveries.foreign.stock, 50);
  assert.equal(unitSupply(state, c, state.army!.corps[0]), 100);
});
test('A completed branch carries supply through its existing rail junction', () => {
  const profiles = [
    profile('capital', ['junction'], { victoryPoints: 5 }),
    profile('junction', ['capital', 'terminal', 'branch']),
    profile('terminal', ['junction'], { urbanTier: 'METROPOLIS' }),
    profile('branch', ['junction']),
  ];
  const c: ConstructionContext = { profiles: new Map(profiles.map((p) => [p.id, p])) };
  let s = recruit(createConstructionState(), c, 'A', 'branch', 'infantry', []);
  let p = processConstructionTick(s, c);
  const branch = {
    ...p.provinces.branch,
    id: 'branch',
    infrastructure: 1,
    works: { FORTIFICATIONS: 0, FLAK_BATTERY: 0, AIRBASE: 0, RADAR_TOWER: 0, NAVAL_PORT: 0 },
    deposits: [],
    unrestRisk: 0,
    factorySlots: [{ id: 'depot', type: 'SUPPLY_DEPOT' as const, costIC: 1, completedAt: 0 }],
  };
  s = { ...s, provinces: { branch } };
  s = supplyTick(s, c);
  assert.equal(s.supply?.deliveries.branch, undefined);
  s = queueRail(s, c, 'A', ['junction', 'branch']);
  s = supplyTick(processConstructionTick(s, c), c);
  s = supplyTick(processConstructionTick(s, c), c);
  assert.deepEqual(s.supply?.deliveries.branch.route, ['capital', 'junction', 'branch']);
  assert.equal(s.supply?.deliveries.branch.stock, 50);
  const cut = supplyTick({ ...s, army: { ...s.army!, control: { junction: 'B' } } }, c);
  assert.equal(cut.supply?.deliveries.branch, undefined);
});
test('A subject capital can supply its overlord over a completed rail line', () => {
  const profiles = [
    profile('subject-capital', ['junction'], { ownerId: 'KGG', victoryPoints: 5 }),
    profile('junction', ['subject-capital', 'border'], { ownerId: 'KGG' }),
    profile('border', ['junction', 'depot'], { ownerId: 'JPN' }),
    profile('depot', ['border'], { ownerId: 'JPN' }),
  ];
  const c: ConstructionContext = { profiles: new Map(profiles.map((p) => [p.id, p])) };
  let s = recruit(createConstructionState(), c, 'JPN', 'depot', 'infantry', []);
  s.provinces.depot = {
    ...provinceState(s, c, 'depot'),
    factorySlots: [{ id: 'depot', type: 'SUPPLY_DEPOT', costIC: 1, completedAt: 0 }],
  };
  s = supplyTick(s, c);
  assert.equal(s.supply?.deliveries.depot, undefined);
  s = queueRail(s, c, 'JPN', ['subject-capital', 'depot']);
  assert.equal(s.queue.at(-1)?.operation, 'rail');
  for (let i = 0; i < 9; i++) s = supplyTick(processConstructionTick(s, c), c);
  assert.deepEqual(s.supply?.deliveries.depot.route, ['subject-capital', 'junction', 'border', 'depot']);
  assert.equal(s.supply?.deliveries.depot.stock, 50);
});
test('Ports feed overseas units after a shipment, and lose supply when the home port falls', () => {
  const profiles = [
    profile('capital', ['depart'], { victoryPoints: 5 }),
    profile('depart', ['capital'], { isCoastal: true }),
    profile('island', ['field'], { isCoastal: true, stateId: 'overseas' }),
    profile('field', ['island'], { stateId: 'overseas' }),
  ];
  const c: ConstructionContext = { profiles: new Map(profiles.map((p) => [p.id, p])) };
  let s = recruit(createConstructionState(), c, 'A', 'field', 'infantry', []);
  for (const id of ['depart', 'island']) {
    const p = provinceState(s, c, id);
    s.provinces[id] = { ...p, works: { ...p.works, NAVAL_PORT: 1 } };
  }
  s = supplyTick(s, c);
  assert.deepEqual(s.supply?.deliveries.island.route, ['capital', 'depart', 'island']);
  assert.equal(s.supply?.deliveries.island.stock, 0);
  s = supplyTick(supplyTick(s, c), c);
  assert.equal(s.supply?.deliveries.island.stock, 50);
  assert.equal(unitSupply(s, c, s.army!.corps[0]), 100);
  const cut = supplyTick({ ...s, army: { ...s.army!, control: { depart: 'B' } } }, c);
  assert.equal(cut.supply?.deliveries.island, undefined);
});
test('A newly built supply depot starts empty even on a one-hop route', () => {
  const profiles = [profile('capital', ['depot'], { victoryPoints: 5 }), profile('depot', ['capital'])];
  const c: ConstructionContext = { profiles: new Map(profiles.map((p) => [p.id, p])) };
  let s = recruit(createConstructionState(), c, 'A', 'depot', 'infantry', []);
  s = { ...s, tick: 7 };
  const p = provinceState(s, c, 'depot');
  s.provinces.depot = {
    ...p,
    factorySlots: [{ id: 'depot', type: 'SUPPLY_DEPOT', costIC: 2, completedAt: 7 }],
  };
  s.supply = {
    jobs: [],
    deliveries: {},
    rails: { [edgeKey('capital', 'depot')]: { a: 'capital', b: 'depot', level: 1 } },
  };
  s = supplyTick(s, c);
  assert.equal(s.supply?.deliveries.depot.stock, 0);
  s = supplyTick({ ...s, tick: 8 }, c);
  assert.equal(s.supply?.deliveries.depot.stock, 50);
});
test('Unserved divisions consume carried supplies in proportion to their size', () => {
  const home = profile('home', []);
  const c: ConstructionContext = { profiles: new Map([[home.id, home]]) };
  let s = recruit(createConstructionState(), c, 'A', home.id, 'infantry', []);
  s = recruit(s, c, 'A', home.id, 'infantry', []);
  s.army!.corps[1].formation = {
    id: 1,
    name: 'Large',
    type: 'infantry',
    line: Array.from({ length: 9 }, () => ({ weapon: 'INFANTRY_EQ', level: 1 })),
    support: [],
  };
  s = supplyTick(s, c);
  assert.deepEqual(
    s.army!.corps.map((u) => u.supplyReserve),
    [97, 73],
  );
  for (let i = 0; i < 3; i++) s = supplyTick(s, c);
  assert.deepEqual(
    s.army!.corps.map((u) => u.supplyReserve),
    [88, 0],
  );
});
test('A sea route can be reassigned to a different home port and landing port', () => {
  const profiles = [
    profile('capital', ['first', 'second'], { victoryPoints: 5 }),
    profile('first', ['capital'], { isCoastal: true }),
    profile('second', ['capital'], { isCoastal: true }),
    profile('landing', [], { ownerId: 'B', isCoastal: true }),
    profile('alternate', [], { ownerId: 'B', isCoastal: true }),
  ];
  const c: ConstructionContext = { profiles: new Map(profiles.map((p) => [p.id, p])) };
  let s = recruit(createConstructionState(), c, 'A', 'capital', 'infantry', []);
  s.army!.corps[0].location = 'landing';
  s.army!.control = { landing: 'A', alternate: 'A' };
  for (const id of ['first', 'second', 'landing', 'alternate']) {
    const p = provinceState(s, c, id);
    s.provinces[id] = { ...p, works: { ...p.works, NAVAL_PORT: 1 } };
  }
  s = supplyTick(s, c);
  assert.deepEqual(s.supply?.deliveries.landing.sea, { key: 'landing', from: 'first', to: 'landing' });
  const changed = setSeaSupplyRoute(s, c, 'A', 'landing', { from: 'second', to: 'alternate' });
  assert.notEqual(changed, s);
  s = supplyTick(changed, c);
  assert.deepEqual(s.supply?.deliveries.alternate.route, ['capital', 'second', 'alternate']);
  assert.equal(s.supply?.deliveries.landing, undefined);
});
test('Supply loses capacity on mountain and river legs and can use a flatter delivery path', () => {
  const profiles = [
    profile('source', ['ridge', 'flat'], { center: [0, 0], victoryPoints: 5 }),
    profile('ridge', ['source', 'hub'], { center: [1, 0], mountain: true }),
    profile('flat', ['source', 'hub'], { center: [0, 1] }),
    profile('hub', ['ridge', 'flat'], { center: [1, 1], urbanTier: 'METROPOLIS' }),
  ];
  const c: ConstructionContext = {
    profiles: new Map(profiles.map((p) => [p.id, p])),
    rivers: [
      {
        id: 'river',
        name: 'river',
        rank: 1,
        bounds: [0.5, -0.5, 0.5, 0.4],
        geometry: {
          type: 'LineString',
          coordinates: [
            [0.5, -0.5],
            [0.5, 0.4],
          ],
        },
      },
    ],
  };
  let s = recruit(createConstructionState(), c, 'A', 'hub', 'infantry', []);
  s = { ...s, tick: (Date.UTC(1930, 6, 1) - Date.UTC(1930, 0, 1)) / 21_600_000 };
  s = supplyTick(supplyTick(s, c), c);
  assert.deepEqual(s.supply?.deliveries.hub.route, ['source', 'ridge', 'hub']);
  assert.equal(s.supply?.deliveries.hub.terrainFactor, 0.9 * 0.95);
  assert.equal(s.supply?.deliveries.hub.stock, 50 * 0.9 * 0.95);
  const sourceOnly = {
    ...s,
    supply: { ...s.supply!, deliveries: { source: s.supply!.deliveries.source } },
  };
  const field = supplyField(sourceOnly, c);
  assert.equal(field.get('ridge'), 100 * (0.7 * 0.85));
  assert.equal(field.get('hub'), 100);
  const winter = averageSupply({ ...sourceOnly, tick: 0 }, c, ['ridge', 'hub']);
  assert.equal(winter.connected, 2);
  assert.ok(Math.abs(winter.terrain - 20.25) < 1e-9);
  assert.ok(Math.abs(winter.season - 39.875) < 1e-9);
  assert.ok(Math.abs(winter.final - 39.875) < 1e-9);
});
test('Winter halves supply and reinforcement once, using local seasons in both hemispheres', () => {
  const profiles = [
    profile('north-hub', ['north'], { victoryPoints: 5, latitude: 50 }),
    profile('north', ['north-hub'], { latitude: 50 }),
    profile('south-hub', ['south'], { ownerId: 'B', victoryPoints: 5, latitude: -45 }),
    profile('south', ['south-hub'], { ownerId: 'B', latitude: -45 }),
  ];
  const c: ConstructionContext = { profiles: new Map(profiles.map((p) => [p.id, p])) };
  let state = recruit(createConstructionState(), c, 'A', 'north', 'infantry', []);
  state = recruit(state, c, 'B', 'south', 'infantry', []);
  state = supplyTick(state, c);
  const [north, south] = state.army!.corps;
  assert.equal(supplyField(state, c).get('north'), 50);
  assert.equal(supplyField(state, c).get('south'), 100);
  assert.equal(reinforcementRate(state, c, north), 0.5);
  assert.equal(reinforcementRate(state, c, south), 1);
  const atMonth = (month: number) => ({
    ...state,
    tick: (Date.UTC(1930, month, 1) - Date.UTC(1930, 0, 1)) / 21_600_000,
  });
  assert.equal(supplyField(atMonth(3), c).get('north'), 85);
  assert.equal(supplyField(atMonth(9), c).get('north'), 90);
  const july = atMonth(6);
  assert.equal(supplyField(july, c).get('north'), 100);
  assert.equal(supplyField(july, c).get('south'), 50);
  assert.equal(reinforcementRate(july, c, south), 0.5);
  for (let i = 0; i < 35; i++) state = supplyTick(state, c);
  assert.equal(unitStock(state, c, state.army!.corps[0]), 50);
});
