import test from 'node:test';
import assert from 'node:assert/strict';
import { createConstructionState } from '../src/engine/construction/state.ts';
import { initialEconomy } from '../src/engine/economy.ts';
import { recordEconomicHistory, restoreEconomicHistory } from '../src/engine/economy-history.ts';

test('Economic history keeps 365 daily observations and updates the most recent day', () => {
  let state = { ...createConstructionState(), economy: { GER: initialEconomy('GER') } };
  for (let day = 0; day < 400; day++) {
    state = recordEconomicHistory({ ...state, tick: day * 4 }, 'GER') as typeof state;
  }
  const lastSample = recordEconomicHistory({ ...state, tick: state.tick + 1 }, 'GER');
  const history = lastSample.economy?.GER.history;
  assert.equal(history?.length, 365);
  assert.equal(history?.[0]?.day, 35);
  assert.equal(history?.at(-1)?.day, 399);
  assert.deepEqual(restoreEconomicHistory(history, 399), history);
});
