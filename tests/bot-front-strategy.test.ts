import test from 'node:test';
import assert from 'node:assert/strict';
import { emptyArmy, recruit } from '../src/engine/army.ts';
import { createConstructionState, provinceState } from '../src/engine/construction/state.ts';
import { planBotFronts } from '../src/engine/bot-fronts.ts';
import { advanceFrontPlans } from '../src/engine/front-plans.ts';
import { newResourceNation } from '../src/engine/resource-setup.ts';
import type { ConstructionState, ProvinceProfile } from '../src/types/construction';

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

test('Overwhelming pressure stops AI attacks and assigns a protected line with extra troops on weak ground', () => {
  let s = setup();
  for (let i = 0; i < 2; i++) s = recruit(s, context, 'GER', 'front', 'infantry', []);
  s = planBotFronts(s, context, 'FRA');
  for (let i = 0; i < 9; i++) s = recruit(s, context, 'FRA', 'enemy-border', 'infantry', []);
  s = planBotFronts({ ...s, tick: 4 }, context, 'FRA');
  const plan = s.army?.groups?.[0].plan;
  assert.equal(plan?.running, false);
  assert.equal(plan?.defense, 'depth');
  assert.deepEqual(new Set(plan?.depthLine), new Set(['rear-hill', 'rear-flat']));
  const orders = advanceFrontPlans(s, context)
    .army?.corps.filter((unit) => unit.nation === 'GER')
    .map((unit) => unit.march?.path.at(-1));
  assert.deepEqual(orders?.sort(), ['rear-flat', 'rear-flat', 'rear-hill']);
});
