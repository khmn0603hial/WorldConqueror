import test from 'node:test';
import assert from 'node:assert/strict';
import { releaseAiDeployment } from '../src/engine/deployment-control.ts';
import { emptyArmy, recruit, resolveCombatTick } from '../src/engine/army.ts';
import { declarePreparedBotWars } from '../src/engine/bot-war-declarations.ts';
import { initialPolitics } from '../src/engine/politics.ts';
import { createConstructionState, provinceState } from '../src/engine/construction/state.ts';
import { planBotFronts } from '../src/engine/bot-fronts.ts';
import { advanceFrontPlans, editCorpsPlan, refreshFronts } from '../src/engine/front-plans.ts';
import { newResourceNation } from '../src/engine/resource-setup.ts';
import type { ConstructionState, ProvinceProfile } from '../src/types/construction';
import { appendOperation, removeOperation } from '../src/engine/operation-branches.ts';
import { seedBorderForts } from '../src/engine/construction/initial-forts.ts';
import { botLogistics } from '../src/engine/bot-logistics.ts';

const province = (
  id: string,
  ownerId: string,
  neighborIds: string[],
  victoryPoints = 0,
  mountain = false,
): ProvinceProfile => ({
  id,
  ownerId,
  neighborIds,
  victoryPoints,
  mountain,
  name: id,
  urbanTier: 'RURAL',
  isCoastal: false,
});
const context = {
  profiles: new Map([
    ['front', province('front', 'GER', ['rear-hill', 'rear-flat', 'enemy-border'])],
    ['rear-hill', province('rear-hill', 'GER', ['front', 'rear-flat'], 0, true)],
    ['rear-flat', province('rear-flat', 'GER', ['front', 'rear-hill'])],
    ['enemy-border', province('enemy-border', 'FRA', ['front', 'industry', 'capital'])],
    ['industry', province('industry', 'FRA', ['enemy-border'])],
    ['capital', province('capital', 'FRA', ['enemy-border'], 5)],
  ]),
};
function setup() {
  const s: ConstructionState = {
    ...createConstructionState(),
    army: emptyArmy(),
    resources: {
      version: 1,
      nextId: 1,
      deals: [],
      nations: {
        GER: { ...newResourceNation(), atWarWith: ['FRA'] },
        FRA: { ...newResourceNation(), atWarWith: ['GER'] },
      },
    },
  };
  return recruit(s, context, 'GER', 'front', 'infantry', []);
}
test('The AI targets industrial or victory provinces beyond the border and revises the route', () => {
  const s = setup();
  const industry = provinceState(s, context, 'industry');
  industry.factorySlots = Array.from({ length: 3 }, (_, i) => ({
    id: 'factory-job-' + i,
    type: 'MILITARY_ARSENAL',
    costIC: 150,
    completedAt: 0,
  }));
  s.provinces.industry = industry;
  const planned = planBotFronts(s, context, 'FRA');
  assert.deepEqual(planned.army?.groups?.[0].plan?.route, ['front', 'enemy-border', 'capital']);
  const capture = { ...planned, tick: 4, army: { ...planned.army!, control: { capital: 'GER' } } };
  const revised = planBotFronts(capture, context, 'FRA');
  assert.equal(revised.army?.groups?.[0].plan?.route.at(-1), 'industry');
});

test('Overwhelming pressure only allows defense in depth from 20% surrender progress', () => {
  const c = {
    profiles: new Map([
      ...context.profiles,
      ['lost-capital', { ...province('lost-capital', 'GER', [], 5), homeland: true }],
      [
        'intact-city',
        { ...province('intact-city', 'GER', [], 1), homeland: true, surrenderPopulation: 100 },
      ],
    ]),
  };
  let s = setup();
  for (let i = 0; i < 2; i++) s = recruit(s, context, 'GER', 'front', 'infantry', []);
  s = planBotFronts(s, c, 'FRA');
  for (let i = 0; i < 9; i++) s = recruit(s, context, 'FRA', 'enemy-border', 'infantry', []);
  s = planBotFronts({ ...s, tick: 4 }, c, 'FRA');
  assert.equal(s.army?.groups?.[0].plan?.defense, 'hold');
  assert.equal(s.army?.groups?.[0].plan?.depthLine, undefined);
  s.army!.control['lost-capital'] = 'FRA';
  s = planBotFronts({ ...s, tick: 8 }, c, 'FRA');
  const plan = s.army?.groups?.[0].plan;
  assert.equal(plan?.running, false);
  assert.equal(plan?.defense, 'depth');
  assert.deepEqual(new Set(plan?.depthLine), new Set(['rear-hill', 'rear-flat']));
  const orders = advanceFrontPlans(s, context)
    .army?.corps.filter((unit) => unit.nation === 'GER')
    .map((unit) => unit.march?.path.at(-1));
  assert.deepEqual(orders?.sort(), ['rear-flat', 'rear-flat', 'rear-hill']);
});
import { liberatedController } from '../src/engine/liberation.ts';

test('AI reserves four fifths of front assignments for home, or for allies when American', () => {
  for (const nation of ['GER', 'USA']) {
    const c = {
      profiles: new Map([
        ['own', { ...province('own', nation, ['enemy']), homeland: true }],
        ['ally', { ...province('ally', 'GBR', ['enemy']), homeland: true }],
        ['enemy', province('enemy', 'FRA', ['own', 'ally'])],
      ]),
    };
    let s = setup();
    s.army = { ...emptyArmy(), factions: { GBR: ['GBR', nation] } };
    s.resources!.nations[nation] = { ...newResourceNation(), atWarWith: ['FRA'] };
    for (let i = 0; i < 10; i++) s = recruit(s, c, nation, 'own', 'infantry', []);
    const result = planBotFronts(s, c, 'FRA');
    const allied = result.army!.groups!.find((g) => g.plan?.front.includes('ally'));
    const home = result.army!.groups!.find((g) => g.plan?.front.includes('own'));
    assert.ok(allied && home);
    assert.equal(
      result.army!.corps.filter((u) => u.group === allied.id).length,
      nation === 'USA' ? 8 : 2,
    );
    assert.equal(result.army!.corps.filter((u) => u.group === home.id).length, nation === 'USA' ? 2 : 8);
    const later = planBotFronts({ ...result, tick: 4 }, c, 'FRA');
    assert.equal(later.army!.groups!.length, 2);
  }
});

test('Liberation returns allied cores while ordinary allied colonies stay under the captor', () => {
  const home = { ...province('allied', 'GBR', []), coreCountryIds: ['GBR'] };
  const colony = { ...province('colony', 'GBR', []), coreCountryIds: ['NAT'] };
  const c = {
    profiles: new Map([
      [home.id, home],
      [colony.id, colony],
    ]),
  };
  const s = setup();
  s.army!.factions = { GBR: ['GBR', 'GER'] };
  s.army!.control = { allied: 'FRA', colony: 'FRA' };
  assert.equal(liberatedController(s, c, 'allied', 'GER'), 'GBR');
  assert.equal(liberatedController(s, c, 'colony', 'GER'), 'GER');
});

test('Opening a new campaign releases automatic defenses and keeps player orders', () => {
  const s = setup();
  const [unit] = s.army!.corps;
  const plan = { opponent: 'FRA', front: ['front'], route: [], running: false };
  s.army!.groups = [
    { id: 10, nation: 'GER', plan, deploymentControl: 'ai' },
    { id: 11, nation: 'GER', fallback: ['front'] },
    { id: 12, nation: 'GER' },
    { id: 13, nation: 'FRA', plan, deploymentControl: 'ai' },
  ];
  s.army!.corps = [
    { ...unit, id: 1, group: 10, planOrder: true, march: { path: ['rear-hill'], elapsed: 1 } },
    { ...unit, id: 2, group: 11, march: { path: ['rear-flat'], elapsed: 1 } },
    { ...unit, id: 3, group: 12 },
  ];
  const next = releaseAiDeployment(editCorpsPlan(s, 12, { plan }), 'GER');
  assert.equal(next.army!.groups![0].plan, undefined);
  assert.equal(next.army!.groups![1].fallback, undefined);
  assert.equal(next.army!.groups![2].plan, plan);
  assert.equal(next.army!.groups![3].plan, plan);
  assert.equal(next.army!.corps[0].march, undefined);
  assert.deepEqual(next.army!.corps[1].march, s.army!.corps[1].march);
});

test('Handing a country to the AI puts its manual corps under AI control, then preserves plans on return', () => {
  const s = setup();
  const corps = s.army!.corps[0];
  corps.group = 10;
  s.army!.groups = [
    {
      id: 10,
      nation: 'GER',
      deploymentControl: 'player',
      plan: { opponent: 'FRA', front: ['front'], route: [], running: false },
    },
  ];
  const handedOver = planBotFronts(s, context, 'FRA', 'GER', true);
  assert.equal(handedOver.army!.groups![0].id, 10);
  assert.equal(handedOver.army!.groups![0].deploymentControl, 'ai');
  assert.equal(handedOver.army!.corps[0].group, 10);
  const returned = planBotFronts(handedOver, context, 'GER', 'FRA', true);
  assert.equal(returned.army!.groups![0], handedOver.army!.groups![0]);
});

test('The adjacent French and German homeland provinces start with level ten and five forts', () => {
  const c = {
    profiles: new Map([...context.profiles].map(([id, p]) => [id, { ...p, homeland: true }])),
  };
  const original = setup();
  const fortified = seedBorderForts(original, c);
  assert.equal(fortified.provinces.front.works.FORTIFICATIONS, 5);
  assert.equal(fortified.provinces['enemy-border'].works.FORTIFICATIONS, 10);
  assert.equal(fortified.provinces['rear-flat'], original.provinces['rear-flat']);
  assert.equal(seedBorderForts(fortified, c), fortified);
});

test('AI prioritizes an unsupplied garrison and connects an existing isolated hub', () => {
  const c = {
    profiles: new Map([
      ['seat', province('seat', 'GER', ['front'], 5)],
      ['front', province('front', 'GER', ['seat'])],
    ]),
  };
  let s = {
    ...setup(),
    army: emptyArmy(),
    supply: { rails: {}, jobs: [], deliveries: {} },
  } as ConstructionState;
  s = recruit(s, c, 'GER', 'front', 'infantry', []);
  const one = botLogistics(s, c, 'GER')[0];
  assert.ok(one?.kind === 'build' && one.building === 'SUPPLY_DEPOT' && one.provinceId === 'front');
  s = recruit(s, c, 'GER', 'front', 'infantry', []);
  assert.ok(botLogistics(s, c, 'GER')[0].score > one.score);
  s.provinces.front = provinceState(s, c, 'front');
  s.provinces.front.factorySlots.push({
    id: 'depot',
    type: 'SUPPLY_DEPOT',
    costIC: 100,
    completedAt: 0,
  });
  const connected = botLogistics(s, c, 'GER')[0];
  assert.ok(connected?.kind === 'rail' && connected.from === 'seat' && connected.to === 'front');
});

test('AI skips neutral borders and collapses duplicate automated fronts after justification', () => {
  const s = setup();
  s.resources!.nations.GER.atWarWith = [];
  s.resources!.nations.FRA.atWarWith = [];
  const [unit] = s.army!.corps;
  const plan = { opponent: 'FRA', front: ['front'], route: [], running: false };
  s.army!.groups = [1, 2].map((id) => ({ id, nation: 'GER', plan, deploymentControl: 'ai' }));
  s.army!.corps = [
    { ...unit, group: 1 },
    { ...unit, id: unit.id + 1, group: 2 },
  ];
  assert.equal(planBotFronts(s, context, 'FRA').army!.groups!.length, 0);
  s.politics = { GER: { ...initialPolitics('GER'), warJustifications: ['FRA'] } };
  const planned = planBotFronts(s, context, 'FRA');
  assert.equal(planned.army!.groups!.length, 1);
  assert.equal(planned.army!.groups![0].plan!.preparing, true);
  const staging = structuredClone(planned);
  staging.army!.corps[0].location = 'rear-flat';
  assert.equal(declarePreparedBotWars(staging, context, 'FRA'), staging);
  assert.equal(declarePreparedBotWars(planned, context, 'GER'), planned);
  assert.deepEqual(declarePreparedBotWars(planned, context, 'FRA').resources!.nations.GER.atWarWith, [
    'FRA',
  ]);
});

test('Peacetime units are repatriated from neutral territory but can remain in allied territory', () => {
  const s = setup();
  s.resources!.nations.GER.atWarWith = [];
  s.resources!.nations.FRA.atWarWith = [];
  s.army!.corps[0].location = 'enemy-border';
  s.army!.corps[0].target = 'capital';
  const returned = resolveCombatTick(s, context).army!.corps[0];
  assert.equal(returned.location, 'front');
  assert.equal(returned.target, undefined);
  s.army!.factions = { FRA: ['FRA', 'GER'] };
  assert.equal(resolveCombatTick(s, context).army!.corps[0].location, 'enemy-border');
});

test('Overseas fronts dispatch homeland units via friendly departure and arrival ports', () => {
  const c = {
    profiles: new Map([
      ['home', province('home', 'GER', ['departure'])],
      ['departure', { ...province('departure', 'GER', ['home']), isCoastal: true }],
      ['arrival', { ...province('arrival', 'GER', ['overseas']), isCoastal: true }],
      ['overseas', province('overseas', 'GER', ['arrival', 'enemy-border'])],
      ['enemy-border', province('enemy-border', 'FRA', ['overseas'])],
    ]),
  };
  const initial = setup();
  initial.army = emptyArmy();
  const s = recruit(initial, c, 'GER', 'home', 'infantry', []);
  for (const id of ['departure', 'arrival']) {
    const port = provinceState(s, c, id);
    port.works.NAVAL_PORT = 1;
    s.provinces[id] = port;
  }
  s.army!.corps[0].group = 1;
  s.army!.groups = [
    { id: 1, nation: 'GER', plan: { opponent: 'FRA', front: ['overseas'], route: [], running: false } },
  ];
  const deployed = advanceFrontPlans(s, c);
  assert.deepEqual(deployed.army!.corps[0].march?.path, ['departure', 'arrival', 'overseas']);
  deployed.army!.corps[0].location = 'departure';
  deployed.army!.corps[0].march!.path.shift();
  const travelled = resolveCombatTick(deployed, c).army!.corps[0];
  assert.ok(travelled.location === 'arrival' || (travelled.march?.elapsed ?? 0) > 0);
});

test('An operation retains its unoccupied objective line and can promote a second line', () => {
  const s = setup();
  const base = { opponent: 'FRA', front: ['front'], route: [], running: false };
  const first = { route: ['front', 'enemy-border', 'capital'], objectives: ['enemy-border', 'capital'] };
  const second = { route: ['front', 'enemy-border', 'industry'], objectives: ['industry'] };
  const plan = appendOperation(appendOperation(base, first), second);
  assert.deepEqual(removeOperation(plan, 0).objectives, ['industry']);
  s.army!.groups = [{ id: 1, nation: 'GER', plan }];
  s.army!.control.capital = 'GER';
  const refreshed = refreshFronts(s, context).army!.groups![0].plan!;
  assert.deepEqual(refreshed.route, ['front', 'enemy-border']);
  assert.deepEqual(refreshed.objectives, ['enemy-border']);
  assert.deepEqual(refreshed.branches?.[0].objectives, ['industry']);
});
