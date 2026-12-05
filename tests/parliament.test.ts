import test from 'node:test';
import assert from 'node:assert/strict';
import { createConstructionState } from '../src/engine/construction/state.ts';
import {
  proposeBill,
  parliamentAction,
  processPoliticsTick,
  initialPolitics,
} from '../src/engine/politics.ts';
import {
  chamber,
  concessionActive,
  evaluateBillVotes,
  ELECTION_TICKS,
} from '../src/engine/parliament.ts';
import { economySpeed } from '../src/engine/economy.ts';
import { factoryEfficiency } from '../src/engine/production.ts';
const setup = () => ({ ...createConstructionState(), politics: { GER: initialPolitics('GER') } });
test('Independents have a limited vote pool and a concession ends after 30 days', () => {
  let s = proposeBill(setup(), 'GER', { category: 'trade', law: 'CLOSED_ECONOMY' });
  s = parliamentAction(s, 'GER', 'concession:TAX_CUT');
  assert.equal(economySpeed(s, 'GER'), 0.9);
  assert.equal(evaluateBillVotes(s.politics!.GER, false).votes[2], true);
  s = parliamentAction(s, 'GER', 'lobby');
  assert.equal(evaluateBillVotes(s.politics!.GER, false).lobbying, 3);
  s = { ...s, tick: 120 };
  assert.equal(concessionActive(s, 'GER', 'TAX_CUT'), false);
});
test('Enabling act requires 65 coalition seats and a vote; election apportions 100 seats', () => {
  let s = setup();
  assert.equal(proposeBill(s, 'GER', { category: 'enabling', law: 'ENABLING_ACT' }), s);
  for (const i of [0, 2]) s = parliamentAction(s, 'GER', 'coalition' + i);
  s = proposeBill(s, 'GER', { category: 'enabling', law: 'ENABLING_ACT' });
  assert.equal(parliamentAction(s, 'GER', 'decree'), s);
  for (let i = 0; i < 28; i++) s = processPoliticsTick(s, 'GER');
  assert.equal(s.politics!.GER.parliamentAbolished, true);
  const after = processPoliticsTick({ ...setup(), tick: ELECTION_TICKS }, 'GER');
  const c = chamber(after.politics!.GER);
  assert.equal(c.independentSeats + c.partySeats.reduce((a, b) => a + b, 0), 100);
  assert.equal(c.nextElection, 2 * ELECTION_TICKS);
});
test('More factories deliver diminishing returns without reducing total output', () => {
  assert.equal(factoryEfficiency(0), 0);
  assert.ok(factoryEfficiency(5) < factoryEfficiency(2));
  assert.ok(factoryEfficiency(5) * 5 > factoryEfficiency(2) * 2);
});
