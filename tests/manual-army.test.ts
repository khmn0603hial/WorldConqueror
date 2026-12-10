import { travelTicks as sailingTicks } from '../src/engine/manual-movement.ts';
import { sharedMovementPath } from '../src/engine/movement-cache.ts';
import { assignFallback } from '../src/engine/fallback-line.ts';
import { orderedCorpsCards, reorderCorps } from '../src/engine/army-groups.ts';
import {
  advanceFrontPlans,
  borderSections,
  frontage,
  refreshFronts,
} from '../src/engine/front-plans.ts';
import assert from 'node:assert/strict';
import test from 'node:test';
import { manualOrder, travelTicks } from '../src/engine/manual-movement.ts';
import { battlefield, order, recruit, resolveCombatTick } from '../src/engine/army.ts';
import {
  basicFormation,
  enqueueTraining,
  trainingTick,
  deployTraining,
  saveFormation,
} from '../src/engine/recruitment.ts';
import { createConstructionState } from '../src/engine/construction/state.ts';
import { newResourceNation } from '../src/engine/resource-setup.ts';
import { deployedEquipment } from '../src/engine/reinforcement.ts';
import type {
  ConstructionState,
  ConstructionContext,
  ProvinceProfile,
} from '../src/types/construction.ts';

test('Dragging a corps card changes the national order without replacing generals or other countries’ corps', () => {
  const first = { id: 1, nation: 'GER', leader: 11 };
  const allied = { id: 2, nation: 'ITA', leader: 22 };
  const last = { id: 3, nation: 'GER', leader: 33 };
  const army = { next: 4, mobilized: [], corps: [], control: {}, groups: [first, allied, last] };
  const reordered = reorderCorps(army, 'GER', first.id, last.id, true);
  assert.equal(reordered.groups, army.groups);
  assert.deepEqual(orderedCorpsCards(reordered, 'GER'), [last, first]);
  assert.deepEqual(orderedCorpsCards(reordered, 'ITA'), [allied]);
  assert.equal(reorderCorps(army, 'GER', first.id, allied.id, true), army);
});
const make = (
  id: string,
  ownerId: string,
  neighborIds: string[],
  mountain = false,
): ProvinceProfile => ({
  id,
  name: id,
  ownerId,
  neighborIds,
  mountain,
  isCoastal: false,
  homeland: id !== 'D',
  urbanTier: 'RURAL',
});
const profiles = [
  make('A', 'X', ['B', 'C']),
  make('B', 'X', ['A', 'D'], true),
  make('C', 'X', ['A', 'D']),
  make('D', 'X', ['B', 'C', 'E']),
  make('E', 'Y', ['D', 'F']),
  make('F', 'Z', ['E']),
];
const ctx: ConstructionContext = {
  profiles: new Map(profiles.map((p) => [p.id, p])),
  resourceGeography: { population: { X: 500000 }, provinces: {}, landBorders: {} },
};
function setup() {
  let s: ConstructionState = {
    ...createConstructionState(),
    resources: {
      version: 1,
      nextId: 1,
      deals: [],
      nations: { X: { ...newResourceNation(), atWarWith: ['Y'] }, Y: newResourceNation() },
    },
  };
  return recruit(s, ctx, 'X', 'A', 'infantry', []);
}
test('Deployed inventory totals only the actual equipment held by the requested nation', () => {
  let s = recruit(setup(), ctx, 'X', 'A', 'infantry', []);
  s = recruit(s, ctx, 'Y', 'E', 'infantry', []);
  const [first, second, foreign] = s.army!.corps;
  first.formation = { ...basicFormation(), line: [{ weapon: 'INFANTRY_EQ', level: 1 }] };
  first.equipment = { 'INFANTRY_EQ:1': 12.5 };
  second.formation = { ...basicFormation(), line: [{ weapon: 'INFANTRY_EQ', level: 2 }] };
  second.equipment = { 'INFANTRY_EQ:2': 7 };
  foreign.formation = first.formation;
  foreign.equipment = { 'INFANTRY_EQ:1': 20 };
  s.production = {
    nextId: 1,
    lines: [],
    equipmentStockpile: { X: { INFANTRY_EQ: 200 } },
    variantStockpile: { X: { 'INFANTRY_EQ:1': 200 } },
  };
  assert.deepEqual(Object.fromEntries(deployedEquipment(s, 'X')), {
    'INFANTRY_EQ:1': 12.5,
    'INFANTRY_EQ:2': 7,
  });
  assert.equal(s.production.equipmentStockpile.X.INFANTRY_EQ, 200);
});
test('An AI move into an undefended enemy province does not generate a defending division', () => {
  let s = setup();
  s.army!.corps[0].location = 'D';
  const id = s.army!.corps[0].id;
  const nextId = s.army!.next;
  s = order(s, ctx, 'X', id, 'E');
  assert.equal(s.army!.corps.length, 1);
  assert.equal(s.army!.next, nextId);
  assert.deepEqual(s.army!.corps[0].march?.path, ['E']);
  for (let i = 0; i < 3; i++) s = resolveCombatTick(s, ctx);
  assert.equal(s.army!.corps.length, 1);
  assert.equal(s.army!.corps[0].location, 'E');
  assert.equal(s.army!.control.E, 'X');
});
test('Manual waypoint orders use fastest allowed path, preserve progress and can cancel in place', () => {
  let s = setup();
  const ids = new Set([1]);
  assert.equal(manualOrder(s, ctx, 'X', ids, 'F', false), s);
  s = manualOrder(s, ctx, 'X', ids, 'D', false);
  assert.deepEqual(s.army!.corps[0].march!.path, ['C', 'D']);
  s = resolveCombatTick(s, ctx);
  s = manualOrder(s, ctx, 'X', ids, 'E', true);
  assert.deepEqual(s.army!.corps[0].march, { path: ['C', 'D', 'E'], elapsed: 1, stops: ['D', 'E'] });
  for (let i = 0; i < 5; i++) s = resolveCombatTick(s, ctx);
  assert.equal(s.army!.corps[0].location, 'D');
  s = recruit(s, ctx, 'Y', 'E', 'infantry', []);
  for (let i = 0; i < 3; i++) s = resolveCombatTick(s, ctx);
  assert.equal(s.army!.corps[0].target, 'E');
  assert.equal(s.army!.corps[0].location, 'D');
  assert.equal(s.army!.corps[0].march!.elapsed, 3);
  s = manualOrder(s, ctx, 'X', ids, 'D', false);
  assert.equal(s.army!.corps[0].march, undefined);
  assert.equal(s.army!.corps[0].target, undefined);
});
test('Training waits for the specified equipment model and snapshots its formation on early deployment', () => {
  let s = setup();
  const f = basicFormation();
  s = saveFormation(s, 'X', f);
  assert.equal(enqueueTraining(s, ctx, 'X', 'D', f), s);
  s = enqueueTraining(s, ctx, 'X', 'A', f);
  s.production = {
    nextId: 1,
    lines: [],
    equipmentStockpile: { X: { INFANTRY_EQ: 30 } },
    variantStockpile: { X: { 'INFANTRY_EQ:2': 30 } },
  };
  assert.equal(trainingTick(s, ctx).army!.training![0].progress, 0);
  s.production.equipmentStockpile.X.INFANTRY_EQ = 50;
  for (let i = 0; i < 12; i++) s = trainingTick(s, ctx);
  const j = s.army!.training![0];
  assert.equal(j.progress, 30);
  const occupied = { ...s, army: { ...s.army!, control: { A: 'Y' } } };
  assert.equal(deployTraining(occupied, ctx, 'X', j.id), occupied);
  assert.equal(s.production!.equipmentStockpile.X.INFANTRY_EQ, 30);
  s = deployTraining(s, ctx, 'X', j.id);
  assert.equal(s.army!.training!.length, 0);
  assert.equal(s.army!.corps.at(-1)?.org, 30);
  assert.equal(s.army!.corps.at(-1)?.formation?.line[0].level, 1);
});
test('River crossings halve attack fire, with terrain and engineers evaluated per approach', () => {
  const a = { ...make('A', 'X', ['B']), center: [0, 0] as [number, number] };
  const b = { ...make('B', 'Y', ['A']), center: [2, 0] as [number, number] };
  const map: ConstructionContext = {
    profiles: new Map([
      ['A', a],
      ['B', b],
    ]),
  };
  const river: ConstructionContext = {
    ...map,
    rivers: [
      {
        id: 'river',
        name: 'River',
        rank: 1,
        bounds: [1, -1, 1, 1],
        geometry: {
          type: 'LineString',
          coordinates: [
            [1, -1],
            [1, 1],
          ],
        },
      },
    ],
  };
  const state = recruit(createConstructionState(), map, 'X', 'A', 'infantry', []);
  const attacker = state.army!.corps[0];
  attacker.target = 'B';
  const plain = battlefield(state, map, 'B').right.soft;
  assert.equal(battlefield(state, river, 'B').right.soft, plain * 0.5);
  assert.ok(travelTicks(river, attacker, 'A', 'B') > travelTicks(map, attacker, 'A', 'B'));
  attacker.support = ['engineer'];
  assert.equal(battlefield(state, river, 'B').right.soft, plain);
  const mountain: ConstructionContext = {
    profiles: new Map([
      ['A', a],
      ['B', { ...b, mountain: true }],
    ]),
  };
  assert.ok(Math.abs(battlefield(state, mountain, 'B').right.soft - plain * 0.8) < 1e-9);
});
test('An enemy port can be landed on after a sea trip, while inland targets without routes cannot', () => {
  const coast = (id: string, ownerId: string, x: number) => ({
    ...make(id, ownerId, []),
    isCoastal: true,
    center: [x, 0] as [number, number],
  });
  const origin = coast('origin', 'X', 0),
    port = coast('port', 'Y', 3);
  const c: ConstructionContext = {
    profiles: new Map([
      ['origin', origin],
      ['port', port],
      ['inland', make('inland', 'Y', [])],
    ]),
  };
  let s: ConstructionState = {
    ...createConstructionState(),
    resources: {
      version: 1,
      nextId: 1,
      deals: [],
      nations: { X: { ...newResourceNation(), atWarWith: ['Y'] }, Y: newResourceNation() },
    },
  };
  for (const id of ['origin', 'port'])
    s.provinces[id] = {
      id,
      infrastructure: 1,
      deposits: [],
      unrestRisk: 0,
      factorySlots: [],
      works: { FORTIFICATIONS: 0, FLAK_BATTERY: 0, AIRBASE: 0, RADAR_TOWER: 0, NAVAL_PORT: 1 },
    };
  s = recruit(s, c, 'X', 'origin', 'infantry', []);
  assert.equal(manualOrder(s, c, 'X', new Set([1]), 'inland', false), s);
  s = manualOrder(s, c, 'X', new Set([1]), 'port', false);
  assert.deepEqual(s.army!.corps[0].march?.path, ['port']);
  const duration = sailingTicks(c, s.army!.corps[0], 'origin', 'port');
  assert.ok(Number.isFinite(duration) && duration >= 2);
  for (let tick = 1; tick < duration; tick++) {
    s = resolveCombatTick(s, c);
    assert.equal(s.army!.corps[0].location, 'origin');
  }
  s = resolveCombatTick(s, c);
  assert.equal(s.army!.corps[0].location, 'port');
  assert.equal(s.army!.control.port, 'X');
});

test('Manual waypoints supersede corps staging and survive active operation updates', () => {
  let s = setup();
  const unit = s.army!.corps[0];
  unit.group = 2;
  s.army!.groups = [
    {
      id: 2,
      nation: 'X',
      plan: { opponent: 'Y', front: ['D'], route: ['D', 'E'], kind: 'advance', running: true },
    },
  ];
  s = advanceFrontPlans(s, ctx);
  assert.equal(s.army!.corps[0].planOrder, true);
  s = manualOrder(s, ctx, 'X', new Set([unit.id]), 'B', true);
  assert.deepEqual(s.army!.corps[0].march?.path, ['B']);
  assert.equal(advanceFrontPlans(s, ctx), s);
});

test('A Japanese front spans home and subject provinces, follows captures and clears its objective', () => {
  const ps = [
    make('home', 'JPN', ['subject', 'left']),
    make('subject', 'KGG', ['home', 'right']),
    make('left', 'CHN', ['home', 'goal']),
    make('right', 'CHN', ['subject', 'goal']),
    make('goal', 'CHN', ['left', 'right']),
  ];
  const c = { ...ctx, profiles: new Map(ps.map((p) => [p.id, p])) };
  const s = setup();
  const borders = frontage(s, c, 'JPN');
  assert.deepEqual(borders.get('CHN'), ['home', 'subject']);
  assert.equal(borders.has('KGG'), false);
  s.army!.groups = [
    {
      id: 7,
      nation: 'JPN',
      plan: {
        opponent: 'CHN',
        front: borders.get('CHN')!,
        route: ['home', 'left'],
        running: true,
        kind: 'advance',
      },
    },
  ];
  s.army!.control.left = 'JPN';
  const plan = refreshFronts(s, c).army!.groups![0].plan!;
  assert.deepEqual(plan.front, ['subject', 'left']);
  assert.deepEqual(plan.route, []);
});

test('Fallback lines require contiguous owned controlled provinces, stage divisions and respect manual orders', () => {
  let s = setup();
  s.army!.corps[0].group = 2;
  s.army!.groups = [
    { id: 2, nation: 'X', plan: { opponent: 'Y', front: ['D'], route: ['D', 'E'], running: true } },
  ];
  assert.equal(assignFallback(s, ctx, 2, ['D', 'E']), s);
  assert.equal(assignFallback(s, ctx, 2, ['A', 'D']), s);
  s = assignFallback(s, ctx, 2, ['C', 'D']);
  assert.deepEqual(s.army!.groups![0].fallback, ['C', 'D']);
  assert.equal(s.army!.groups![0].plan, undefined);
  s = advanceFrontPlans(s, ctx);
  assert.deepEqual(s.army!.corps[0].march?.path, ['C']);
  s = manualOrder(s, ctx, 'X', new Set([1]), 'B', false);
  assert.equal(advanceFrontPlans(s, ctx), s);
  assert.deepEqual(assignFallback(s, ctx, 2, []).army!.corps[0].march?.path, ['B']);
});

test('Belgian mainland and colonial frontages form independent French assignments', () => {
  const profiles = [
    make('lille', 'FRA', ['sedan', 'bel']),
    make('sedan', 'FRA', ['lille', 'bel']),
    make('brazzaville', 'FRA', ['congo']),
    make('bel', 'BEL', ['lille', 'sedan']),
    make('congo', 'BEL', ['brazzaville']),
  ];
  const c = { profiles: new Map(profiles.map((p) => [p.id, p])) };
  const borders = frontage(createConstructionState(), c, 'FRA');
  assert.deepEqual(borderSections(c, borders.get('BEL')!), [['lille', 'sedan'], ['brazzaville']]);
});

test('Matching orders reuse a cached route and blocked marches retain shift waypoints', () => {
  let s = setup();
  const [u] = s.army!.corps;
  const other = { ...u, id: 2 };
  const paths = new Set(['C', 'B', 'D']);
  let searches = 0;
  const cached = (unit: typeof u) =>
    sharedMovementPath(
      s,
      ctx,
      unit,
      'test',
      'A',
      'D',
      false,
      (_from, to) => paths.has(to),
      () => {
        searches++;
        return [paths.has('C') ? 'C' : 'B', 'D'];
      },
    );
  assert.equal(cached(other), cached(u));
  assert.equal(searches, 1);
  paths.delete('C');
  assert.deepEqual(cached(other), ['B', 'D']);
  assert.equal(searches, 2);

  s = manualOrder(s, ctx, 'X', new Set([u.id]), 'D', false);
  s = manualOrder(s, ctx, 'X', new Set([u.id]), 'E', true);
  s.army!.control.C = 'Z';
  s = resolveCombatTick(s, ctx);
  assert.deepEqual(s.army!.corps[0].march?.path, ['B', 'D']);
  s.army!.control.B = 'Z';
  s = resolveCombatTick(s, ctx);
  assert.deepEqual(s.army!.corps[0].march?.stops, ['D', 'E']);
  assert.deepEqual(s.army!.corps[0].march?.path, []);
  s.army!.control.C = 'X';
  for (let i = 0; i < 20; i++) s = resolveCombatTick(s, ctx);
  assert.equal(s.army!.corps[0].location, 'E');
});
