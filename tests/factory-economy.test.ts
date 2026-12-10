import { initialEconomy } from '../src/engine/economy.ts';
import { enqueuePaidBuild } from '../src/engine/construction/paid-queue.ts';
import { newResourceNation } from '../src/engine/resource-setup.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  initializeFactoryEconomy,
  assignedFactories,
  jobSpeed,
} from '../src/engine/construction/factory-economy.ts';
import { createConstructionState } from '../src/engine/construction/state.ts';
import { enqueueBuild } from '../src/engine/construction/queue.ts';
import { processConstructionTick } from '../src/engine/construction/tick.ts';
import type { ConstructionContext } from '../src/types/construction.ts';
const context: ConstructionContext = {
  profiles: new Map(
    Array.from({ length: 30 }, (_, i) => [
      String(i),
      {
        id: String(i),
        name: String(i),
        ownerId: 'GER',
        urbanTier: 'METROPOLIS' as const,
        isCoastal: false,
        neighborIds: [],
      },
    ]),
  ),
};
test('Actual civilian factories are allocated once, capped at 15 per parallel project', () => {
  let state = initializeFactoryEconomy(createConstructionState(), context, { GER: 24 });
  assert.equal(state.nations.GER.buildingCounts.CIVILIAN_COMPLEX, 24);
  assert.equal(initializeFactoryEconomy(state, context, { GER: 24 }), state);
  for (let i = 0; i < 3; i++)
    state = enqueueBuild(state, context, 'GER', String(i), 'MILITARY_ARSENAL').state;
  assert.deepEqual([...assignedFactories(state, context).values()], [15, 9, 0]);
  assert.deepEqual([...assignedFactories(state, context, 0.5).values()], [12, 0, 0]);
  const next = processConstructionTick(state, context);
  assert.equal(next.queue[0].investedIC, 15 * 0.0625 * 1.45);
  assert.equal(next.queue[1].investedIC, 9 * 0.0625 * 1.45);
  assert.equal(next.queue[2].investedIC, 0);
  state = { ...state, queue: state.queue.map((j, i) => (i === 0 ? { ...j, factoryLimit: 5 } : j)) };
  assert.deepEqual([...assignedFactories(state, context).values()], [15, 9, 0]);
  const zero = {
    ...state,
    nations: {
      ...state.nations,
      GER: {
        ...state.nations.GER,
        buildingCounts: { ...state.nations.GER.buildingCounts, CIVILIAN_COMPLEX: 0 },
      },
    },
  };
  assert.deepEqual([...assignedFactories(zero, context).values()], [0, 0, 0]);
});
test('Infrastructure speed excludes self-building and zero allocation produces no work', () => {
  let state = initializeFactoryEconomy(createConstructionState(), context, { GER: 24 });
  state = enqueueBuild(state, context, 'GER', '0', 'INFRASTRUCTURE').state;
  assert.equal(jobSpeed(state, context, state.queue[0].id, 15), 0.9375);
  assert.equal(processConstructionTick(state, context, 0).queue[0].investedIC, 0);
});

test('A zero treasury preserves construction progress and funding resumes the same job', () => {
  let state = initializeFactoryEconomy(createConstructionState(), context, { GER: 24 });
  state = enqueueBuild(state, context, 'GER', '0', 'INFRASTRUCTURE').state;
  state.queue[0].investedIC = 5;
  state.resources = {
    version: 1,
    nextId: 1,
    deals: [],
    nations: { GER: { ...newResourceNation(), treasury: 0 } },
  };
  const paused = processConstructionTick(state, context);
  assert.deepEqual(paused.queue, state.queue);
  assert.equal(paused.tick, state.tick + 1);
  paused.resources!.nations.GER.treasury = 10;
  const running = processConstructionTick(paused, context);
  assert.equal(running.queue[0].investedIC, 5 + 15 * 0.0625 * 1.05);
  assert.equal(running.resources!.nations.GER.feeTotals?.constructionUpkeep, 0.01875);
});

test('Maximum construction reserves the affordable quantity at the inflated price', () => {
  const state = initializeFactoryEconomy(createConstructionState(), context, { GER: 5 });
  state.economy = { GER: initialEconomy('GER') };
  state.resources = {
    version: 1,
    nextId: 1,
    deals: [],
    nations: { GER: { ...newResourceNation(), treasury: 20.4 } },
  };
  const result = enqueuePaidBuild(state, context, 'GER', '10', 'INFRASTRUCTURE', true);
  assert.equal(result.ok, true);
  assert.equal(result.state.queue.length, 1);
  assert.ok(Math.abs(result.state.resources!.nations.GER.treasury - 2.2) < 1e-8);
});
