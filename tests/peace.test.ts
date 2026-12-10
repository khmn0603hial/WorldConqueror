import { controlledCountryLabels } from '../src/render/controlled-country-labels.ts';
import { layoutCountryLabels } from '../src/render/country-labels.ts';
import { addColonialSubjects } from '../src/engine/colonial-subjects.ts';
import { joinWars } from '../src/engine/subject-wars.ts';
import { resolveGovernmentEvent } from '../src/engine/politics.ts';
import { declareWar, divisionVisible, eliminated } from '../src/engine/diplomacy.ts';
import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { createConstructionState } from '../src/engine/construction/state.ts';
import { restoreConstruction } from '../src/engine/construction/persistence.ts';
import { createConstructionContext } from '../src/engine/construction/context.ts';
import { startingEuropeanDepots } from '../src/engine/construction/initial-supply.ts';
import { isSupplyHub } from '../src/engine/railway.ts';
import { initializeResources } from '../src/engine/resource-setup.ts';
import { addManchurianFront, startFront } from '../src/engine/manchurian-front.ts';
import { addSubject } from '../src/engine/war-setup.ts';
import { peaceTick, finishPeace, cityLoss } from '../src/engine/peace.ts';
import { manualOrder, isSeaLeg } from '../src/engine/manual-movement.ts';
import { recruit } from '../src/engine/army.ts';
import type { ConstructionContext, ProvinceProfile } from '../src/types/construction.ts';
import type { State } from '../src/types/world.ts';
const read = (f: string) =>
  JSON.parse(readFileSync(new URL('../public/' + f + '.json', import.meta.url), 'utf8'));
test('Scenario forces, puppet war, overseas route and state annexation', () => {
  const world = addSubject(addManchurianFront(read('world'), read('manchurian-front')));
  const ctx = createConstructionContext(world, read('construction-profiles'));
  let state = startFront(initializeResources(createConstructionState(), ctx), ctx);
  const metros = [...ctx.profiles.values()].filter((p) => p.europeanMetropolis);
  const depots = startingEuropeanDepots(ctx);
  assert.equal(depots.length, Math.round(metros.length / 3));
  assert.equal(
    metros.filter((p) => state.provinces[p.id]?.factorySlots.some((f) => f.type === 'SUPPLY_DEPOT'))
      .length,
    depots.length,
  );
  const inland = metros.find((p) => !p.portName && p.victoryPoints !== 5 && !depots.includes(p))!;
  assert.equal(isSupplyHub(state, inland), false);
  for (const [n, count] of [
    ['USA', 20],
    ['GBR', 25],
    ['FRA', 15],
    ['GER', 11],
    ['CHN', 10],
    ['JPN', 15],
    ['SOV', 20],
    ['KGG', 1],
  ] as const)
    assert.equal(state.army!.corps.filter((u) => u.nation === n).length, count, n);
  assert.ok(state.resources!.nations.KIA.atWarWith.includes('KGG'));
  assert.deepEqual(
    state.army!.formations?.SOV?.filter((f) => f.type === 'infantry').map((f) => f.line.length),
    [1],
  );
  const unit =
    state.army!.corps.find(
      (u) => u.formation?.name === '관동군' && u.location.startsWith('JPN-state-0629'),
    ) ?? state.army!.corps.find((u) => u.formation?.name === '관동군')!;
  assert.equal(unit.formation?.line.length, 10);
  assert.deepEqual(
    state.army!.formations?.USA?.filter((f) => f.type === 'infantry').map((f) => f.line.length),
    [9],
  );
  for (const id of ['GBR', 'FRA']) {
    assert.equal(state.production?.variantStockpile?.[id]['ARMOR:1'], 500);
    assert.equal(state.production?.variantStockpile?.[id]['INFANTRY_EQ:1'], 10000);
    assert.ok(state.army!.formations?.[id].some((f) => f.type === 'mechanized'));
  }
  assert.deepEqual(
    state.army!.formations?.JPN?.find((f) => f.name === '관동군'),
    unit.formation,
  );
  const home = [...ctx.profiles.values()].find((p) => p.ownerId === 'JPN' && p.victoryPoints === 5)!;
  const ordered = manualOrder(state, ctx, 'JPN', new Set([unit.id]), home.id, false);
  const path = [
    unit.location,
    ...(ordered.army!.corps.find((u) => u.id === unit.id)?.march?.path ?? []),
  ];
  assert.ok(path.some((id, i) => i > 0 && isSeaLeg(ctx, path[i - 1], id)));
  state.army!.control['KIA-front-1'] = 'JPN';
  assert.equal(cityLoss(state, ctx, 'KIA').percent, 100);
  state = peaceTick(state, ctx, 'JPN');
  assert.ok(state.army!.peace?.some((p) => p.loser === 'KIA'));
  state = finishPeace(state, ctx, 'KIA', ['KIA-front']);
  assert.equal(state.army!.annexed?.['KIA-front-1'], 'JPN');
  assert.ok(eliminated(state, ctx, 'KIA'));
  assert.equal(declareWar(state, ctx, 'JPN', 'KIA'), state);
  assert.equal(divisionVisible(state, ctx, 'USA', home.id), false);
  state.politics = { ...state.politics, USA: { ...state.politics?.USA!, warJustifications: ['GER', 'FRA'] } };
  const atWar = declareWar(state, ctx, 'USA', 'GER');
  assert.ok(atWar.resources?.nations.USA.atWarWith.includes('GER'));
  assert.ok(atWar.resources?.nations.GER.atWarWith.includes('USA'));
  const germanCities = cityLoss(atWar, ctx, 'GER').cities;
  assert.ok(germanCities.length > 1);
  const control = atWar.army!.control;
  const berlin = germanCities.find((p) => p.victoryPoints === 5)!;
  control[berlin.id] = 'USA';
  assert.equal(cityLoss(atWar, ctx, 'GER').percent, 30);
  assert.equal(peaceTick(atWar, ctx, 'USA'), atWar);
  for (const city of germanCities) control[city.id] = 'USA';
  assert.equal(cityLoss(atWar, ctx, 'GER').percent, 100);
  assert.ok(peaceTick(atWar, ctx, 'USA').army?.peace?.some((p) => p.loser === 'GER'));
  const invasion = declareWar(state, ctx, 'USA', 'FRA');
  const french = cityLoss(invasion, ctx, 'FRA');
  const paris = french.cities.find((p) => p.victoryPoints === 5)!;
  const metz = french.cities.find((p) => p.name === '메츠')!;
  invasion.army!.control[metz.id] = 'USA';
  assert.equal(cityLoss(invasion, ctx, 'FRA').percent, 0.75);
  invasion.army!.control[paris.id] = 'USA';
  assert.equal(cityLoss(invasion, ctx, 'FRA').percent, 70.75);
  assert.equal(peaceTick(invasion, ctx, 'USA'), invasion);
  for (const city of french.cities) invasion.army!.control[city.id] = 'USA';
  assert.equal(cityLoss(invasion, ctx, 'FRA').percent, 100);
  const profiles = [...ctx.profiles.values()];
  const coastal = new Set(profiles.filter((p) => p.isCoastal).map((p) => p.ownerId));
  const ports = new Set(
    profiles.filter((p) => p.portName && state.provinces[p.id]?.works.NAVAL_PORT).map((p) => p.ownerId),
  );
  assert.deepEqual(
    [...coastal].filter((id) => !ports.has(id)),
    [],
  );
});
test('A player overlord decides a subject call once; AI overlords enter immediately', () => {
  const world = addColonialSubjects(
    addSubject(addManchurianFront(read('world'), read('manchurian-front'))),
  );
  const ctx = createConstructionContext(world, read('construction-profiles'));
  const fresh = initializeResources(createConstructionState(), ctx);
  const human = startFront(fresh, ctx, 'JPN');
  assert.ok(human.resources!.nations.KGG.atWarWith.includes('KIA'));
  assert.equal(human.resources!.nations.JPN.atWarWith.includes('KIA'), false);
  const call = human.politics!.JPN.events!.history.find((e) => e.kind === 'subject_call')!;
  assert.equal(call.warCall!.child, 'KGG');
  const refused = resolveGovernmentEvent(human, 'JPN', call.id, 'no', ctx);
  assert.equal(joinWars(refused, 'JPN'), refused);
  const joined = resolveGovernmentEvent(human, 'JPN', call.id, 'yes', ctx);
  assert.ok(joined.resources!.nations.KIA.atWarWith.includes('JPN'));
  assert.ok(startFront(fresh, ctx, 'KIA').resources!.nations.JPN.atWarWith.includes('KIA'));
  const labels = controlledCountryLabels(world, layoutCountryLabels(world), { 'KIA-front-1': 'JPN' });
  assert.ok(!labels.some((l) => l.nation === 'KIA'));
  assert.ok(labels.some((l) => l.nation === 'JPN'));
  for (const id of ['PHI', 'VIN', 'ISM'])
    assert.ok(world.countries.some((c) => c.id === id && c.ownedStateIds.length));
});
test('A defeated subject is settled only in the overlord conference', () => {
  const world = addSubject(addManchurianFront(read('world'), read('manchurian-front')));
  const ctx = createConstructionContext(world, read('construction-profiles'));
  const s = startFront(initializeResources(createConstructionState(), ctx), ctx, 'KIA');
  const child = cityLoss(s, ctx, 'KGG').cities;
  assert.ok(child.length);
  for (const city of child) s.army!.control[city.id] = 'KIA';
  assert.equal(cityLoss(s, ctx, 'KGG').percent, 100);
  assert.equal(peaceTick(s, ctx, 'KIA'), s);
  for (const city of cityLoss(s, ctx, 'JPN').cities) s.army!.control[city.id] = 'KIA';
  const peace = peaceTick(s, ctx, 'KGG');
  assert.equal(peace.army!.peace?.length, 1);
  assert.deepEqual(peace.army!.peace![0].subjects, ['KGG']);
  const territory = world.countries.find((c) => c.id === 'KGG')!.ownedStateIds;
  const ended = finishPeace(peace, ctx, 'JPN', territory);
  assert.ok(eliminated(ended, ctx, 'KGG'));
});
test('A peace treaty evacuates divisions from returned provinces after applying annexations', () => {
  function province(id: string, ownerId: string, longitude: number): ProvinceProfile {
    return {
      id,
      name: id,
      ownerId,
      center: [longitude, 20],
      urbanTier: 'RURAL',
      isCoastal: true,
      neighborIds: [],
    };
  }
  const profiles = [
    province('home-across-seam', 'winner', 179.75),
    province('distant-home', 'winner', -140),
    province('returned', 'loser', -179.75),
    province('annexed', 'loser', -177),
    province('ally-home', 'ally', -178.5),
    province('ally-returned', 'subject', -178),
    province('neutral', 'neutral', -169),
    province('prior-annexation', 'neutral', -167),
  ];
  const retained: State = {
    id: 'annexed-state',
    name: 'Annexed',
    ownerId: 'loser',
    controllerId: 'winner',
    coreCountryIds: ['loser'],
    provinceIds: ['annexed'],
    cityIds: [],
    geometry: { type: 'Polygon', coordinates: [] },
    center: [-177, 20],
    bounds: [-178, 19, -176, 21],
    boundaryBasis: 'generated-strategic',
    provinceDensity: { count: 1, ruleId: 'test', label: 'test' },
    isCapital: false,
    isFrontier: true,
    historicalRegion: null,
  };
  const c: ConstructionContext = {
    profiles: new Map(profiles.map((p) => [p.id, p])),
    politicalStates: [retained],
  };
  let s = createConstructionState();
  for (const [n, p] of [
    ['winner', 'home-across-seam'],
    ['winner', 'distant-home'],
    ['ally', 'ally-home'],
    ['neutral', 'neutral'],
  ])
    s = recruit(s, c, n, p, 'infantry', []);
  const army = s.army!;
  const [returning, staying, ally, neutral] = army.corps;
  returning.location = 'returned';
  returning.target = 'annexed';
  returning.march = { path: ['annexed'], elapsed: 1 };
  returning.retreat = { from: 'annexed', tick: 0 };
  staying.location = 'annexed';
  ally.location = 'ally-returned';
  army.control = {
    returned: 'winner',
    annexed: 'winner',
    'ally-returned': 'ally',
    'distant-home': 'subject',
    'home-across-seam': 'loser',
    'prior-annexation': 'loser',
    neutral: 'unrelated-occupier',
  };
  army.annexed = { 'prior-annexation': 'winner' };
  army.defeated = ['loser', 'subject'];
  army.peace = [{ winner: 'winner', loser: 'loser', subjects: ['subject'] }];
  assert.deepEqual(restoreConstruction(JSON.stringify(s), c).army?.control, army.control);
  const legacy = { ...s, army: { ...army, peace: [] } };
  const restored = restoreConstruction(JSON.stringify(legacy), c).army!;
  assert.equal(restored.control['home-across-seam'], undefined);
  assert.equal(restored.control['distant-home'], undefined);
  assert.equal(restored.control['prior-annexation'], 'winner');
  const settled = finishPeace(s, c, 'loser', ['annexed-state']);
  assert.deepEqual(settled.army!.control, {
    annexed: 'winner',
    'prior-annexation': 'winner',
    neutral: 'unrelated-occupier',
  });
  const [evacuated, retainedUnit, allyUnit, neutralUnit] = settled.army!.corps;
  assert.equal(evacuated.location, 'home-across-seam');
  assert.equal(evacuated.target, undefined);
  assert.equal(evacuated.march, undefined);
  assert.equal(evacuated.retreat, undefined);
  assert.equal(retainedUnit.location, 'annexed');
  assert.equal(allyUnit.location, 'ally-home');
  assert.deepEqual(neutralUnit, neutral);
  assert.equal(s.army!.corps[0].location, 'returned');
  assert.equal(finishPeace(settled, c, 'loser', ['annexed-state']), settled);
});
