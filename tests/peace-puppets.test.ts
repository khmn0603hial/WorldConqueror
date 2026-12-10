import test from 'node:test';
import assert from 'node:assert/strict';
import { negotiate } from '../src/engine/conference.ts';
import { finishPeace } from '../src/engine/peace-settlement.ts';
import { createConstructionState } from '../src/engine/construction/state.ts';
import { emptyArmy } from '../src/engine/army.ts';
import { newResourceNation } from '../src/engine/resource-setup.ts';
import { subjectName } from '../src/data/subjects.ts';
import type { Conference } from '../src/types/army.ts';
import type { ConstructionContext, ConstructionState } from '../src/types/construction.ts';

const conference = (): Conference => ({
  order: ['GER', 'GBR'],
  turn: 0,
  points: { GER: 8, GBR: 8 },
  claims: {},
  satisfied: [],
});

test('Canceling a demand refunds its cost without canceling the other puppet regions', () => {
  let v = negotiate(conference(), 'GER', 'puppet-claim', 'east');
  v = negotiate(v, 'GBR', 'pass');
  v = negotiate(v, 'GER', 'puppet-claim', 'north');
  const next = negotiate(v, 'GER', 'cancel', 'east');
  assert.deepEqual(next.claims, { north: 'GER' });
  assert.deepEqual(next.puppetClaims, { north: true });
  assert.equal(next.points.GER, 7);
  assert.equal(next.turn, v.turn);
  assert.equal(negotiate(v, 'GBR', 'cancel', 'east'), v);
});

test('A successful puppet bid takes only that province group and creates numeric cores', () => {
  const regions = ['east', 'north', 'west', 'capital'];
  let v = negotiate(conference(), 'GER', 'claim', 'east');
  v = negotiate(v, 'GBR', 'puppet-claim', 'east');
  v = negotiate(v, 'GER', 'yield');
  v = negotiate(v, 'GER', 'pass');
  v = negotiate(v, 'GBR', 'puppet-claim', 'north');
  v = negotiate(v, 'GER', 'puppet-claim', 'north');
  v = negotiate(v, 'GBR', 'bid');
  v = negotiate(v, 'GER', 'yield');
  assert.deepEqual(v.claims, { east: 'GBR', north: 'GBR' });
  assert.deepEqual(v.puppetClaims, { east: true, north: true });
  const c = {
    profiles: new Map(
      regions.map((id) => [id, { id, ownerId: 'FRA', victoryPoints: id === 'east' ? 5 : 0 }]),
    ),
    politicalStates: regions.map((id) => ({ id, ownerId: 'FRA', provinceIds: [id] })),
  } as unknown as ConstructionContext;
  const s: ConstructionState = {
    ...createConstructionState(),
    army: { ...emptyArmy(), defeated: ['FRA'], peace: [{ winner: 'GER', loser: 'FRA', conference: v }] },
    resources: {
      version: 1,
      nextId: 1,
      deals: [],
      nations: Object.fromEntries(['GER', 'GBR', 'FRA'].map((id) => [id, newResourceNation()])),
    },
  };
  const next = finishPeace(s, c, 'FRA', Object.keys(v.claims));
  assert.deepEqual(next.army?.annexed, { east: '001', north: '001' });
  assert.deepEqual(next.army?.focusCores, { east: '001', north: '001' });
  assert.deepEqual(next.army?.puppetCountries?.['001'], { origin: 'FRA', sponsor: 'GBR', seat: 'east' });
  assert.equal(
    subjectName('001', (id) => ({ GBR: '영국', '001': '프랑스' })[id]!, next.army),
    '영국령 프랑스',
  );
  assert.ok(next.resources?.nations['001'].transitAllies.includes('GBR'));
  assert.ok(!next.army?.defeated?.includes('FRA'));
});

test('Losing a contested puppet demand leaves the other puppet regions and their points intact', () => {
  let v = negotiate(conference(), 'GER', 'claim', 'east');
  v = negotiate(v, 'GBR', 'puppet-claim', 'north');
  v = negotiate(v, 'GER', 'pass');
  v = negotiate(v, 'GBR', 'puppet-claim', 'east');
  v = negotiate(v, 'GER', 'bid');
  v = negotiate(v, 'GBR', 'yield');
  assert.deepEqual(v.claims, { east: 'GER', north: 'GBR' });
  assert.deepEqual(v.puppetClaims, { north: true });
  assert.equal(v.points.GBR, 7);
});
