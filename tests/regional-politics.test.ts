import test from 'node:test';
import assert from 'node:assert/strict';
import { createConstructionState } from '../src/engine/construction/state.ts';
import {
  applyRegionalAction,
  ideologyOrigins,
  setIdeologyOrigin,
  processRegionalPolitics,
  regionalProfile,
} from '../src/engine/regional-politics.ts';
import type { State } from '../src/types/world.ts';
import type { ConstructionState } from '../src/types/construction.ts';

const region = (id: string, longitude: number, isCapital = false) =>
  ({
    id,
    ownerId: 'GER',
    controllerId: 'GER',
    provinceIds: [id],
    isCapital,
    center: [longitude, 45],
  }) as State;
const capital = region('capital', 10, true);
const industrial = region('industrial', 11);
const distant = region('distant', 32);
const regions = [capital, industrial, distant];
function fixture(): ConstructionState {
  const state = createConstructionState();
  for (const r of regions) {
    state.provinces[r.id] = {
      id: r.id,
      infrastructure: 3,
      unrestRisk: 0,
      deposits: [],
      works: { FORTIFICATIONS: 0, FLAK_BATTERY: 0, AIRBASE: 0, RADAR_TOWER: 0, NAVAL_PORT: 0 },
      factorySlots: Array.from({ length: r === industrial ? 6 : 0 }, (_, i) => ({
        id: String(i),
        type: 'CIVILIAN_COMPLEX',
        completedAt: 0,
        costIC: 160,
      })),
    };
  }
  return state;
}
test('Capital and industrial support differ while unrest starts at ten', () => {
  const state = fixture();
  assert.equal(regionalProfile(state, industrial).risk, 10);
  assert.ok(
    regionalProfile(state, capital).popularity[1] > regionalProfile(state, distant).popularity[1],
  );
  assert.ok(
    regionalProfile(state, industrial).popularity[0] > regionalProfile(state, distant).popularity[0],
  );
  const after = processRegionalPolitics(state, 'GER', regions);
  assert.ok(regionalProfile(after, industrial).risk > 10);
  assert.equal(regionalProfile(after, distant).risk, 10);
});
test('Regional actions require industry for uprisings and march influence declines with distance', () => {
  const state = fixture();
  assert.equal(applyRegionalAction(state, 'GER', distant, 'uprising', regions), state);
  const uprising = applyRegionalAction(state, 'GER', industrial, 'uprising', regions);
  assert.ok(
    regionalProfile(uprising, industrial).popularity[0] >
      regionalProfile(state, industrial).popularity[0] + 15,
  );
  const marched = setIdeologyOrigin(state, 'GER', capital, 3, regions);
  const after = processRegionalPolitics(marched, 'GER', regions);
  const delta = (r: State) =>
    regionalProfile(after, r).popularity[3] - regionalProfile(marched, r).popularity[3];
  assert.ok(delta(capital) > delta(distant));
  for (const r of regions)
    assert.ok(Math.abs(regionalProfile(after, r).popularity.reduce((a, b) => a + b, 0) - 100) < 1e-8);
});

test('Soviet states start with four political factions and each ideology has a single origin', () => {
  const state = fixture();
  const soviet = regions.map((r) => ({ ...r, ownerId: 'SOV', controllerId: 'SOV' }));
  assert.equal(ideologyOrigins(state, 'SOV', soviet).filter(Boolean).length, 1);
  const after = processRegionalPolitics(state, 'SOV', soviet);
  for (const region of soviet) {
    assert.deepEqual(regionalProfile(state, region).popularity, [70, 10, 10, 10]);
    assert.ok(regionalProfile(after, region).popularity.every((share) => share > 0));
  }
  const german = ideologyOrigins(state, 'GER', regions);
  assert.equal(german[1]?.id, capital.id);
  assert.equal(german[3], undefined);
  const changed = setIdeologyOrigin(state, 'GER', distant, 3, regions);
  assert.equal(ideologyOrigins(changed, 'GER', regions)[3]?.id, distant.id);
});
