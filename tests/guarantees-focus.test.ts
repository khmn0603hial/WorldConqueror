import test from 'node:test';
import assert from 'node:assert/strict';
import { focusById } from '../src/data/german-focuses.ts';
import { uzhhorodProvinceId } from '../src/data/czech-partition.ts';
import { emptyArmy, recruit } from '../src/engine/army.ts';
import { createConstructionState } from '../src/engine/construction/state.ts';
import { declareWar, warDeclarationBlock } from '../src/engine/diplomacy.ts';
import { newResourceNation } from '../src/engine/resource-setup.ts';
import { scenarioDiplomacy } from '../src/engine/scenario-diplomacy.ts';
import { applyGermanFocus } from '../src/engine/german-focus-effects.ts';
import { advanceGermanFocus, germanFocusLock, startGermanFocus } from '../src/engine/german-focus.ts';
import { europeWarTick } from '../src/engine/europe-war.ts';
import { setIndependenceGuarantee } from '../src/engine/guarantees.ts';
import { resolveGermanAppeal } from '../src/engine/german-focus-diplomacy.ts';
import { restoreFocusCores } from '../src/engine/focus-territory.ts';
import { removeAnnexedForces } from '../src/engine/annexed-forces.ts';
import { currencyIncome } from '../src/engine/trade-currency.ts';
import { initialPolitics, processPoliticsTick, proposeBill } from '../src/engine/politics.ts';
import { hasWarJustification, warPreparations } from '../src/engine/war-justifications.ts';
import { planBotFronts } from '../src/engine/bot-fronts.ts';
import type { Army } from '../src/types/army';
import type { ConstructionState, ConstructionContext, ProvinceProfile } from '../src/types/construction';
import type { State } from '../src/types/world';

const ids = ['GER', 'ITA', 'GBR', 'FRA', 'SOV', 'POL', 'BEL', 'HOL', 'LUX', 'ROM', 'CZE', 'DEN', 'AUS'];
const profile = (id: string, ownerId: string): ProvinceProfile => ({
  id,
  ownerId,
  name: id,
  urbanTier: 'METROPOLIS',
  isCoastal: false,
  neighborIds: [],
});
const setup = (): ConstructionState => ({
  ...createConstructionState(),
  army: emptyArmy(),
  resources: {
    version: 1,
    nextId: 1,
    deals: [],
    nations: Object.fromEntries(ids.map((id) => [id, newResourceNation()])),
  },
});
const context: ConstructionContext = { profiles: new Map(ids.map((id) => [id, profile(id, id)])) };

test('Guarantees block an attack and British and French guarantors answer a German invasion', () => {
  const initial = scenarioDiplomacy(setup());
  assert.deepEqual(initial.army?.factions, { GBR: ['GBR'], SOV: ['SOV'] });
  assert.deepEqual(initial.army?.guarantees?.FRA, ['POL', 'BEL', 'HOL', 'ROM', 'CZE', 'DEN']);
  assert.match(warDeclarationBlock(initial, context, 'GBR', 'DEN') ?? '', /독립을 보장/);
  const justified = {
    ...initial,
    politics: { ...initial.politics, GER: { ...initialPolitics('GER'), warJustifications: ['POL'] } },
  };
  const war = declareWar(justified, context, 'GER', 'POL');
  for (const guarantor of ['GBR', 'FRA'])
    assert.ok(war.resources?.nations[guarantor].atWarWith.includes('GER'));
  const date = (Date.UTC(1937, 0, 1) - Date.UTC(1930, 0, 1)) / 21600000;
  const later = scenarioDiplomacy({ ...initial, tick: date });
  assert.deepEqual(later.army?.factions?.GBR, ['GBR', 'FRA']);
});

test('A war justification requires approval, alerts both AI borders, and is consumed on declaration', () => {
  const initial = scenarioDiplomacy(setup());
  const proposal = { category: 'foreign', law: 'WAR_JUSTIFICATION', targetNation: 'POL' } as const;
  assert.equal(declareWar(initial, context, 'GER', 'POL'), initial);
  const started = proposeBill(initial, 'GER', proposal);
  assert.equal(started.politics?.GER.bill?.ticks, 28);
  assert.ok(warPreparations(started).get('POL')?.has('GER'));
  assert.ok(warPreparations(started).get('GER')?.has('POL'));
  assert.ok(warPreparations(started).get('FRA')?.has('GER'));
  assert.ok(warPreparations(started).get('GBR')?.has('GER'));
  const border = {
    profiles: new Map([
      ['GER', { ...profile('GER', 'GER'), neighborIds: ['POL', 'FRA'] }],
      ['POL', { ...profile('POL', 'POL'), neighborIds: ['GER'] }],
      ['FRA', { ...profile('FRA', 'FRA'), neighborIds: ['GER'] }],
    ]),
  };
  const units = recruit(
    recruit(started, border, 'GER', 'GER', 'infantry', []),
    border,
    'POL',
    'POL',
    'infantry',
    [],
  );
  const staging = planBotFronts(recruit(units, border, 'FRA', 'FRA', 'infantry', []), border, null);
  assert.deepEqual(
    staging.army?.groups?.map((group) => [group.nation, group.plan?.opponent, group.plan?.running]),
    [
      ['GER', 'POL', false],
      ['FRA', 'GER', false],
      ['POL', 'GER', false],
    ],
  );
  assert.equal(declareWar(started, context, 'GER', 'POL'), started);
  let next = started;
  for (let tick = 1; tick <= 28; tick++) next = processPoliticsTick({ ...next, tick }, 'GER');
  assert.equal(hasWarJustification(next, 'GER', 'POL'), true);
  assert.equal(hasWarJustification(declareWar(next, context, 'GER', 'POL'), 'GER', 'POL'), false);
  const dissolved = {
    ...initial,
    politics: { GER: { ...initialPolitics('GER'), parliamentAbolished: true } },
  };
  const immediate = proposeBill(dissolved, 'GER', proposal);
  assert.equal(immediate.politics?.GER.bill, undefined);
  assert.equal(hasWarJustification(immediate, 'GER', 'POL'), true);
});

test('The German Benelux focus grants eligible war justifications without declaring war', () => {
  const initial = setIndependenceGuarantee(setup(), 'GER', 'BEL', true);
  const s = applyGermanFocus(initial, context, focusById.get('benelux-bypass')!);
  assert.deepEqual(s.politics?.GER.warJustifications, ['HOL', 'LUX']);
  assert.deepEqual(s.resources?.nations.GER.atWarWith, []);
  assert.equal(s.worldTension, 25);
});

test('Barbarossa opens in 1941 only after all four western countries surrender', () => {
  const tick = (Date.UTC(1941, 0, 1) - Date.UTC(1930, 0, 1)) / 21_600_000;
  const current = setup();
  current.tick = tick;
  current.germanFocus = { branch: 0, completed: [], appeals: [], reports: [], pact: true };
  current.army!.capitulated = ['FRA', 'BEL', 'HOL'];
  current.army!.europe = { neutral: [] };
  assert.match(germanFocusLock(current, 'barbarossa', context), /룩셈부르크/);
  assert.equal(
    europeWarTick({ ...current, tick: tick + 1_000 }, context, 'GER').germanFocus?.pact,
    true,
  );
  current.army!.defeated = ['LUX'];
  assert.match(germanFocusLock({ ...current, tick: tick - 1 }, 'barbarossa', context), /1941/);
  const planned = startGermanFocus(current, context, 'barbarossa');
  assert.equal(planned.germanFocus!.active!.id, 'barbarossa');
  assert.ok(warPreparations(planned, context).get('SOV')?.has('GER'));
  const completed = advanceGermanFocus(
    { ...planned, tick: planned.germanFocus!.active!.finish },
    context,
    'GER',
  );
  assert.equal(completed.germanFocus?.pact, false);
  assert.equal(completed.worldTension, 25);
  assert.ok(hasWarJustification(completed, 'GER', 'SOV'));
  const war = declareWar(completed, context, 'GER', 'SOV');
  assert.ok(war.resources?.nations.SOV.atWarWith.includes('GER'));
});

test('The Slovak puppet receives Uzhhorod alone from Ruthenia, including existing puppet saves', () => {
  const uzhhorod = uzhhorodProvinceId;
  const eastern = {
    profiles: new Map([uzhhorod, 'ruthenia-east', 'slovakia'].map((id) => [id, profile(id, 'CZE')])),
    politicalStates: [
      { ownerId: 'CZE', historicalRegion: '루테니아', provinceIds: [uzhhorod, 'ruthenia-east'] },
      { ownerId: 'CZE', historicalRegion: '슬로바키아', provinceIds: ['slovakia'] },
    ] as State[],
  };
  const s = {
    ...setup(),
    germanFocus: {
      branch: 0,
      completed: ['czech'],
      appeals: [{ focus: 'czech', target: 'CZE' }],
      reports: [],
    },
  };
  const choice = resolveGermanAppeal(s, eastern, 'czech', 'CZE', true);
  assert.equal(choice.army?.annexed?.[uzhhorod], undefined);
  const puppet = resolveGermanAppeal(choice, eastern, 'czech', 'GER', true);
  assert.deepEqual(puppet.army?.annexed, { 'ruthenia-east': 'GER', slovakia: 'SLO', [uzhhorod]: 'SLO' });
  assert.equal(puppet.army?.focusCores?.[uzhhorod], 'SLO');
  const annexed = resolveGermanAppeal(choice, eastern, 'czech', 'GER', false);
  assert.equal(annexed.army?.annexed?.[uzhhorod], 'GER');
  const old = {
    ...puppet,
    army: {
      ...puppet.army!,
      control: { ...puppet.army!.control, [uzhhorod]: 'GER' },
      annexed: { ...puppet.army!.annexed, [uzhhorod]: 'GER' },
      focusCores: { ...puppet.army!.focusCores, [uzhhorod]: 'GER' },
    },
  };
  assert.deepEqual(restoreFocusCores(old, eastern).army?.annexed, puppet.army?.annexed);
  const occupied = {
    ...old,
    army: { ...old.army, control: { ...old.army.control, [uzhhorod]: 'POL' } },
  };
  assert.equal(restoreFocusCores(occupied, eastern), occupied);
});

test('German investment grants ten factories, the Axis recruits Italy, and expansion raises tension', () => {
  const sites = new Map([
    ['a', profile('a', 'GER')],
    ['b', profile('b', 'GER')],
  ]);
  const invested = applyGermanFocus(setup(), { profiles: sites }, focusById.get('daimler-investment')!);
  assert.equal(invested.nations.GER.buildingCounts.MILITARY_ARSENAL, 10);
  assert.equal(
    new Set(Object.values(invested.provinces).flatMap((p) => p.factorySlots.map((f) => f.id))).size,
    10,
  );
  const axis = applyGermanFocus(invested, context, focusById.get('axis-charter')!);
  assert.deepEqual(axis.army?.factions?.GER, ['GER', 'ITA']);
  const tense = applyGermanFocus({ ...axis, worldTension: 50 }, context, focusById.get('saar')!);
  assert.equal(tense.worldTension, 75);
  const treasury = {
    ...tense,
    germanFocus: { completed: ['democratic-treasury'], appeals: [], reports: [] },
  };
  const game = {
    provinces: {},
    landBorders: {},
    construction: treasury,
    resources: treasury.resources!,
  };
  treasury.nations.GER.buildingCounts.CIVILIAN_COMPLEX = 20;
  assert.equal(currencyIncome('GER', game), 1.1);
});

test('An ultimatum cannot target a protected or eliminated country and full annexation clears its forces', () => {
  const ready: ConstructionState = {
    ...setup(),
    tick: 13000,
    germanFocus: {
      branch: 0,
      completed: ['command'],
      appeals: [{ focus: 'anschluss', target: 'AUS' }],
      reports: [],
    },
  };
  assert.match(
    germanFocusLock(setIndependenceGuarantee(ready, 'GER', 'AUS', true), 'anschluss', context),
    /독립보장/,
  );
  const army = {
    ...ready.army!,
    corps: [
      { id: 1, nation: 'AUS' },
      { id: 2, nation: 'GER' },
    ],
    training: [{ nation: 'AUS' }],
  } as Army;
  const region = { id: 'austria', ownerId: 'AUS', provinceIds: ['AUS'] } as State;
  const annexed = resolveGermanAppeal(
    { ...ready, army },
    { ...context, politicalStates: [region] },
    'anschluss',
    'AUS',
    true,
  );
  assert.deepEqual(
    annexed.army?.corps.map((unit) => unit.id),
    [2],
  );
  assert.deepEqual(annexed.army?.training, []);
  assert.match(germanFocusLock(annexed, 'anschluss', context), /존재하지/);
  assert.equal(
    removeAnnexedForces({ ...army, annexed: { BEL: 'GER' } }, context, ['AUS']).corps.length,
    2,
  );
});
