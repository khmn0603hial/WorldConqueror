import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { emptyArmy, muster, battlefield } from '../src/engine/army.ts';
import { createConstructionState } from '../src/engine/construction/state.ts';
import { createConstructionContext } from '../src/engine/construction/context.ts';
import { newResourceNation } from '../src/engine/resource-setup.ts';
import { europeWarTick, prepare1939Diplomacy } from '../src/engine/europe-war.ts';
import { enterWar } from '../src/engine/subject-wars.ts';
import { peaceTick, finishPeace } from '../src/engine/peace.ts';
import { resolveGovernmentEvent } from '../src/engine/politics.ts';
import { breakGermanSovietPact } from '../src/engine/partition-pacts.ts';
import { seedScenarioArmies } from '../src/engine/scenario-armies.ts';
import { divisionCounterScale } from '../src/render/map-detail.ts';
import type {
  ConstructionContext,
  ConstructionState,
  ProvinceProfile,
} from '../src/types/construction.ts';

const provinces = [
  ['berlin', 'GER', 13, 52, '베를린', true],
  ['warsaw', 'POL', 21, 52, '바르샤바', true],
  ['lviv', 'POL', 24, 49, '리비우', true],
  ['london', 'GBR', 0, 51, '런던 주', true],
  ['small', 'GBR', 0, 51, '런던 주', false],
  ['smaller', 'GBR', 0, 51, '런던 주', false],
  ['paris', 'FRA', 2, 49, '파리', true],
  ['vichy', 'FRA', 3.4, 46.1, '비시', true],
  ['corsica', 'FRA', 9, 42, '코르시카', false],
  ['algiers', 'FRA', 3, 36, '알제리', false],
  ['tunis', 'FRA', 10, 36, '튀니지', false],
  ['rabat', 'FRA', -6, 34, '모로코', false],
  ['rome', 'ITA', 12, 42, '로마', true],
  ['moscow', 'SOV', 37, 55, '모스크바', true],
] as const;
const profiles = provinces.map(([id, ownerId, x, y, name, city]): ProvinceProfile => ({
  id,
  name,
  ownerId,
  center: [x, y],
  landAreaEstimate: id === 'small' ? 2 : 1,
  homeland: city,
  victoryPoints: city ? 5 : 0,
  urbanTier: city ? 'METROPOLIS' : 'RURAL',
  isCoastal: false,
  neighborIds: [],
  coreCountryIds: [ownerId],
}));
const context = {
  profiles: new Map(profiles.map((p) => [p.id, p])),
  politicalStates: [
    ...provinces
      .filter(([id]) => !['london', 'small', 'smaller'].includes(id))
      .map(([id, ownerId, , , name]) => ({
        id,
        name,
        ownerId,
        provinceIds: [id],
        coreCountryIds: [ownerId],
      })),
    {
      id: 'london',
      name: '런던 주',
      ownerId: 'GBR',
      isCapital: true,
      provinceIds: ['london', 'small', 'smaller'],
      coreCountryIds: ['GBR'],
    },
  ],
} as ConstructionContext;

function scenario(): ConstructionState {
  return prepare1939Diplomacy({
    ...createConstructionState(),
    army: {
      ...emptyArmy(),
      factions: { GER: ['GER', 'ITA'], GBR: ['GBR', 'FRA', 'POL'], SOV: ['SOV'] },
      guarantees: { GBR: ['POL'], FRA: ['POL'] },
    },
    germanFocus: { branch: 0, completed: [], appeals: [], reports: [] },
    resources: {
      version: 1,
      nextId: 1,
      deals: [],
      nations: Object.fromEntries(
        ['GER', 'ITA', 'POL', 'FRA', 'GBR', 'SOV'].map((id) => [id, newResourceNation()]),
      ),
    },
  });
}

function occupy(s: ConstructionState, provinces: Record<string, string>) {
  return { ...s, army: { ...s.army!, control: { ...s.army!.control, ...provinces } } };
}

test('Allied Poland capitulates separately, is partitioned under the pact and can form a London government', () => {
  let s = enterWar(scenario(), 'GER', 'POL');
  assert.deepEqual(s.army?.guarantees, { GBR: [], FRA: [] });
  assert.ok(s.resources?.nations.GBR.atWarWith.includes('GER'));
  s = peaceTick(occupy(s, { warsaw: 'GER', lviv: 'GER' }), context, 'GER');
  assert.ok(s.army?.capitulated?.includes('POL'));
  assert.equal(s.army?.peace, undefined);
  s = europeWarTick(s, context, 'GBR');
  assert.deepEqual(s.resources?.nations.SOV.atWarWith, ['POL']);
  assert.ok(!s.resources?.nations.GBR.atWarWith.includes('SOV'));
  const polishPlayer = peaceTick(s, context, 'POL');
  assert.equal(polishPlayer.army?.europe?.exiles?.POL, 'smaller');
  assert.ok(!polishPlayer.army?.defeated?.includes('POL'));
  s = peaceTick(s, context, 'GBR');
  assert.equal(s.army?.peace, undefined);
  assert.equal(s.army?.annexed?.warsaw, 'GER');
  assert.equal(s.army?.annexed?.lviv, 'SOV');
  assert.deepEqual(s.resources?.nations.POL.atWarWith, []);
  const event = s.politics!.GBR.events!.history.find((item) => item.kind === 'exile_request')!;
  s = resolveGovernmentEvent(s, 'GBR', event.id, 'yes', context);
  assert.equal(s.army?.europe?.exiles?.POL, 'smaller');
  assert.equal(s.army?.corps.filter((u) => u.nation === 'POL').length, 5);
  assert.equal(s.army?.capitals?.POL, 'smaller');
  assert.ok(!s.army?.defeated?.includes('POL'));
  s.army!.casualties = { SOV: 500_000 };
  s.army!.europe!.sovietPolishLosses = 500;
  s = peaceTick(occupy(s, { london: 'GER' }), context, 'SOV');
  const conference = s.army?.peace?.find((p) => p.loser === 'GBR')?.conference;
  assert.equal(conference?.points.SOV, 1);
});

test('Poland remains a victor against the Axis and reopens its unresolved war with stationed Soviet troops', () => {
  let s = enterWar(enterWar(scenario(), 'GER', 'POL'), 'SOV', 'POL');
  s = breakGermanSovietPact(s);
  s = enterWar(s, 'GER', 'SOV');
  s = peaceTick(occupy(s, { warsaw: 'GER', lviv: 'SOV' }), context, 'SOV');
  muster(s.army!, 'SOV', 'lviv', 'infantry', []);
  s = peaceTick(occupy(s, { berlin: 'SOV' }), context, 'SOV');
  const accord = s.army?.peace?.find((p) => p.loser === 'GER');
  assert.ok(accord?.conference?.order.includes('POL'));
  assert.ok(!accord?.subjects?.includes('POL'));
  s = finishPeace(s, context, 'GER', ['warsaw'], 'SOV');
  assert.equal(s.army?.annexed?.warsaw, undefined);
  assert.equal(s.army?.control.lviv, undefined);
  assert.ok(s.resources?.nations.SOV.atWarWith.includes('POL'));
  assert.ok(!s.resources?.nations.SOV.atWarWith.includes('GBR'));
  assert.equal(battlefield(s, context, 'lviv').left.units[0].nation, 'POL');
  assert.equal(battlefield(s, context, 'lviv').right.units[0].nation, 'SOV');
});

test('Defeated Soviet government loses all claim to the Polish contribution even after puppeting', () => {
  let s = enterWar(enterWar(scenario(), 'GER', 'POL'), 'SOV', 'POL');
  s = enterWar(breakGermanSovietPact(s), 'GER', 'SOV');
  s.army!.europe!.sovietPolishLosses = 12000;
  s = peaceTick(occupy(s, { moscow: 'GER' }), context, 'GER');
  const accord = s.army?.peace?.find((p) => p.loser === 'SOV')!;
  assert.ok(accord);
  accord.puppet = 'GER';
  s = finishPeace(s, context, 'SOV', [], 'GER');
  assert.equal(s.army?.subjects?.SOV, 'GER');
  assert.equal(s.army?.europe?.sovietCreditVoided, true);
  assert.equal(s.army?.europe?.sovietPolishLosses, 0);
  s = peaceTick(occupy(s, { london: 'GER' }), context, 'GER');
  assert.ok(!s.army?.peace?.find((p) => p.loser === 'GBR')?.conference?.order.includes('SOV'));
});

test('French defeat offers both territorial outcomes and the Vichy option creates ten exile divisions', () => {
  const s = peaceTick(
    occupy(enterWar(scenario(), 'GER', 'FRA'), { paris: 'GER', vichy: 'GER' }),
    context,
    'GER',
  );
  assert.equal(s.army?.peace, undefined);
  const event = s.politics!.GER.events!.history.find((item) => item.kind === 'french_settlement')!;
  let v = resolveGovernmentEvent(s, 'GER', event.id, 'yes', context);
  assert.equal(v.army?.subjects?.VCH, 'GER');
  for (const id of ['vichy', 'algiers', 'tunis', 'rabat']) assert.equal(v.army?.annexed?.[id], 'VCH');
  const exile = v.politics!.GBR.events!.history.find((item) => item.kind === 'exile_request')!;
  v = resolveGovernmentEvent(v, 'GBR', exile.id, 'yes', context);
  assert.equal(v.army?.corps.filter((u) => u.nation === 'FRA').length, 10);
  const annex = resolveGovernmentEvent(s, 'GER', event.id, 'no', context);
  assert.equal(annex.army?.annexed?.vichy, 'GER');
  assert.equal(annex.army?.annexed?.corsica, 'ITA');
  assert.equal(annex.army?.annexed?.algiers, 'ITA');
  assert.ok(!annex.politics?.GBR?.events?.history.some((item) => item.kind === 'exile_request'));
});

test('Scenario snapshots seed 20 and 45 Polish divisions and counters follow map zoom', () => {
  const read = (file: string) =>
    JSON.parse(readFileSync(new URL('../public/' + file, import.meta.url), 'utf8'));
  const map = createConstructionContext(read('world.json'), read('construction-profiles.json'));
  for (const [year, count] of [
    [1936, 20],
    [1939, 45],
  ]) {
    const { state } = read('scenarios/' + year + '.json');
    assert.equal(
      seedScenarioArmies(state, map, year).army?.corps.filter((u) => u.nation === 'POL').length,
      count,
    );
  }
  assert.equal(divisionCounterScale(2), 2 * divisionCounterScale(1));
  assert.equal(divisionCounterScale(9), 1);
});

test('1939 German divisions deploy with Kar98k and Panzer III J equipment', () => {
  const read = (file: string) =>
    JSON.parse(readFileSync(new URL('../public/' + file, import.meta.url), 'utf8'));
  const c = createConstructionContext(read('world.json'), read('construction-profiles.json'));
  const seeded = seedScenarioArmies(read('scenarios/1939.json').state, c, 1939);
  const divisions = seeded.army!.corps.filter((u) => u.nation === 'GER');
  assert.equal(divisions.length, 160);
  assert.equal(divisions.filter((u) => u.formation?.name === '3호전차사단').length, 10);
  for (const unit of divisions) {
    assert.ok(unit.formation);
    for (const b of unit.formation.line) {
      if (b.weapon === 'INFANTRY_EQ') assert.equal(b.level, 3);
      if (b.weapon === 'ARMOR') assert.equal(b.level, 6);
    }
  }
});
