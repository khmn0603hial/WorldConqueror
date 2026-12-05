import { TAX_POLICIES, taxPreferences } from '../src/engine/tax-policy.ts';
import { initialEconomy } from '../src/engine/economy.ts';
import { newResourceNation } from '../src/engine/resource-setup.ts';
import {
  coalitionLock,
  decideEvent,
  eventState,
  negotiate,
  relation,
} from '../src/engine/coalitions.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createConstructionState, nationState } from '../src/engine/construction/state.ts';
import {
  proposeBill,
  finishBill,
  resolveGovernmentEvent,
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
  assert.equal(economySpeed(s, 'GER'), 0.99);
  assert.equal(evaluateBillVotes(s.politics!.GER, false).votes[2], true);
  assert.equal(parliamentAction(s, 'GER', 'lobby'), s);
  s.politics!.GER.power = 600;
  s = parliamentAction(s, 'GER', 'lobby');
  assert.equal(s.politics!.GER.power, 300);
  assert.equal(evaluateBillVotes(s.politics!.GER, false).lobbying, 3);
  s = { ...s, tick: 120 };
  assert.equal(concessionActive(s, 'GER', 'TAX_CUT'), false);
});
test('Enabling act requires 65 coalition seats and a vote; election apportions 100 seats', () => {
  let s = setup();
  assert.equal(proposeBill(s, 'GER', { category: 'enabling', law: 'ENABLING_ACT' }), s);
  s = proposeBill(s, 'GER', { category: 'trade', law: 'LIMITED_EXPORTS' });
  for (const i of [0, 2]) s = parliamentAction(s, 'GER', 'coalition' + i);
  for (let i = 0; i < 28; i++) s = processPoliticsTick(s, 'GER');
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

test('Coalition negotiations require a campaign or bill; refusals and notices persist', () => {
  const base = initialPolitics('GER');
  assert.ok(coalitionLock(base, 'GER', 0, 0));
  const trade = proposeBill(setup(), 'GER', { category: 'trade', law: 'FREE_TRADE' }).politics!.GER;
  const rejected = negotiate(trade, 'GER', 0, 0);
  assert.equal(rejected.legitimacy, 70);
  assert.equal(relation(rejected, 1, 0), 0);
  const event = eventState(rejected).history[0];
  assert.equal(event.kind, 'rejected');
  assert.deepEqual(event.refusal, { affinity: 1, preference: -3, legitimacyLoss: 5 });
  assert.equal(decideEvent(rejected, event.id, 'yes'), rejected);
  assert.equal(
    eventState(decideEvent(rejected, event.id, 'acknowledged')).history[0].status,
    'acknowledged',
  );
  const during = proposeBill(setup(), 'GER', { category: 'trade', law: 'LIMITED_EXPORTS' }).politics!
    .GER;
  assert.ok(negotiate(during, 'GER', 2, 0).coalition.includes(2));
  let state = processPoliticsTick({ ...setup(), tick: ELECTION_TICKS }, 'GER');
  const eventId = eventState(state.politics!.GER).history[0].id;
  const no = decideEvent(state.politics!.GER, eventId, 'no');
  assert.equal(no.legitimacy, 75);
  state = processPoliticsTick({ ...state, tick: ELECTION_TICKS + 240 }, 'GER');
  assert.equal(eventState(state.politics!.GER).history.length, 0);
  assert.equal(state.politics!.GER.legitimacy, 78);
});

test('Lobbying charges cash and power and a successful law charges once at enactment', () => {
  const initial = setup();
  initial.politics.GER.power = 500;
  const treasury = { ...newResourceNation(), treasury: 149 };
  const initialState = {
    ...initial,
    resources: { version: 1 as const, nextId: 1, deals: [], nations: { GER: treasury } },
  };
  assert.equal(proposeBill(initialState, 'GER', { category: 'trade', law: 'FREE_TRADE' }), initialState);
  treasury.treasury = 449;
  let state = proposeBill(initialState, 'GER', { category: 'trade', law: 'FREE_TRADE' });
  assert.equal(state.resources!.nations.GER.treasury, 449);
  state = parliamentAction(state, 'GER', 'lobby');
  assert.equal(state.resources!.nations.GER.treasury, 149);
  assert.equal(state.politics!.GER.power, 200);
  assert.equal(parliamentAction(state, 'GER', 'decree'), state);
  state = {
    ...state,
    resources: {
      ...state.resources!,
      nations: { GER: { ...state.resources!.nations.GER, treasury: 150 } },
    },
  };
  state = parliamentAction(state, 'GER', 'decree');
  assert.equal(state.resources!.nations.GER.treasury, 0);
  assert.equal(state.resources!.nations.GER.law, 'FREE_TRADE');
  assert.equal(state.resources!.nations.GER.feeTotals?.legislation, 150);
});

test('AI bills are free to submit and the ruling party defaults to no unless the player approves', () => {
  const state = {
    ...setup(),
    tick: 360,
    resources: { version: 1 as const, nextId: 1, deals: [], nations: { GER: newResourceNation() } },
  };
  let offered = processPoliticsTick(state, 'GER');
  const aiBill = offered.politics!.GER.bill;
  assert.equal(aiBill?.category, 'trade');
  assert.equal(aiBill?.ticks, 28);
  assert.ok(aiBill?.sponsor !== undefined);
  assert.equal(offered.politics!.GER.aiProposal, undefined);
  if (aiBill?.category !== 'trade') throw new Error('Expected trade bill');
  const player = proposeBill(state, 'GER', { category: 'trade', law: aiBill.law });
  const expected = evaluateBillVotes(player.politics!.GER, false);
  const initial = evaluateBillVotes(offered.politics!.GER, false);
  assert.equal(initial.votes[1], false);
  assert.equal(expected.votes[1], true);
  assert.equal(offered.resources!.nations.GER.treasury, state.resources.nations.GER.treasury);
  const voteEvent = aiBill.voteEvent!;
  offered = resolveGovernmentEvent(offered, 'GER', voteEvent, 'yes');
  assert.deepEqual(evaluateBillVotes(offered.politics!.GER, false), expected);
  for (let i = 1; i <= 28; i++)
    offered = processPoliticsTick({ ...offered, tick: state.tick + i }, 'GER');
  assert.equal(offered.politics!.GER.bill, undefined);
  assert.equal(offered.politics!.GER.result, expected.total >= 51 ? '법안 통과' : '법안 부결');
});

test('Treasury and shortages can move opposition votes toward a public-interest tax increase', () => {
  const s = setup();
  const nation = newResourceNation();
  nation.treasury = 0;
  nation.stockpile.RATIONS = 0;
  const state = {
    ...s,
    economy: { GER: initialEconomy('GER') },
    resources: { version: 1 as const, nextId: 1, deals: [], nations: { GER: nation } },
  };
  const urgent = Array.from({ length: 20 }, (_, i) =>
    taxPreferences({ ...state, tick: i * 28 }, 'GER', 'HIGH'),
  );
  assert.ok(urgent.some((parties) => parties.includes(2) || parties.includes(3)));
  nation.treasury = 2000;
  assert.deepEqual(taxPreferences(state, 'GER', 'HIGH'), []);
  const bill = proposeBill(state, 'GER', { category: 'tax', law: 'HIGH' });
  const enacted = parliamentAction(bill, 'GER', 'decree');
  assert.equal(enacted.economy?.GER.taxLevel, 'HIGH');
  assert.ok(TAX_POLICIES.HIGH.income > 1 && TAX_POLICIES.HIGH.unrest > 0);
});

test('A general election apportions party seats by current popular support', () => {
  const state = setup();
  state.politics.GER.popularity = [60, 20, 10, 10];
  state.tick = ELECTION_TICKS;
  const elected = processPoliticsTick(state, 'GER');
  assert.deepEqual(chamber(elected.politics!.GER).partySeats, [54, 18, 9, 9]);
});
test('A majority-approved unfunded bill is discarded and offers a one-time factory sale', () => {
  const initial = setup();
  const profile = {
    id: 'p',
    name: 'Test',
    ownerId: 'GER',
    urbanTier: 'RURAL' as const,
    isCoastal: false,
    neighborIds: [],
  };
  const context = { profiles: new Map([[profile.id, profile]]) };
  const nation = nationState(initial, 'GER');
  const state = {
    ...initial,
    resources: {
      version: 1 as const,
      nextId: 1,
      deals: [],
      nations: { GER: { ...newResourceNation(), treasury: 0 } },
    },
    provinces: {
      p: {
        id: 'p',
        infrastructure: 1,
        works: { FORTIFICATIONS: 0, FLAK_BATTERY: 0, AIRBASE: 0, RADAR_TOWER: 0, NAVAL_PORT: 0 },
        deposits: [],
        unrestRisk: 10,
        factorySlots: [
          { id: 'factory', type: 'CIVILIAN_COMPLEX' as const, costIC: 100, completedAt: 0 },
        ],
      },
    },
    nations: { GER: { ...nation, buildingCounts: { ...nation.buildingCounts, CIVILIAN_COMPLEX: 1 } } },
  };
  const pending = proposeBill(state, 'GER', { category: 'trade', law: 'FREE_TRADE' }, 2);
  const politics = pending.politics!.GER;
  const rejected = finishBill(pending, 'GER', politics, false);
  assert.ok(!eventState(rejected.politics!.GER).history.some((event) => event.kind === 'factory_sale'));
  const unfunded = finishBill(pending, 'GER', politics, true);
  assert.equal(unfunded.politics!.GER.bill, undefined);
  const event = eventState(unfunded.politics!.GER).history.find(
    (entry) => entry.kind === 'factory_sale',
  )!;
  const sold = resolveGovernmentEvent(unfunded, 'GER', event.id, 'yes', context);
  assert.equal(sold.resources!.nations.GER.treasury, 100);
  assert.equal(sold.provinces.p.factorySlots.length, 0);
  assert.equal(sold.nations.GER.buildingCounts.CIVILIAN_COMPLEX, 0);
  assert.equal(resolveGovernmentEvent(sold, 'GER', event.id, 'yes', context), sold);
});
