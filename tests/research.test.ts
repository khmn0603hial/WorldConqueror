import test from 'node:test';
import assert from 'node:assert/strict';
import { createConstructionState } from '../src/engine/construction/state.ts';
import {
  assignResearch,
  nationResearch,
  processResearchTick,
  restoreResearch,
  techLevel,
} from '../src/engine/research.ts';

test('Research saves progress and unlocks the next level without duplicating active projects', () => {
  const first = 'weapon:ARMOR:2',
    next = 'weapon:ARMOR:3';
  const initial = { ...createConstructionState(), tick: 365 * 8 };
  assert.equal(assignResearch(initial, 'GER', next), initial);
  let state = assignResearch(initial, 'GER', first);
  assert.equal(assignResearch(state, 'GER', first), state);
  for (let i = 0; i < 50; i++) state = processResearchTick(state);
  assert.equal(nationResearch(state, 'GER').slots[0]?.progress, 50);
  assert.deepEqual(restoreResearch(state.research, new Set(['GER']), state.tick), state.research);
  for (let i = 0; i < 150; i++) state = processResearchTick(state);
  assert.equal(techLevel(state, 'GER', 'ARMOR'), 2);
  assert.equal(nationResearch(state, 'GER').slots[0], null);
  assert.notEqual(assignResearch(state, 'GER', next), state);
});
