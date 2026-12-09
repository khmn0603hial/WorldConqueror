import assert from 'node:assert/strict';
import test from 'node:test';
import { seaCourse, seaDistance, seaGrid } from '../src/engine/sea-regions.ts';
import { regionAuthority } from '../src/engine/region-authority.ts';
import type { State } from '../src/types/world.ts';
import type { Army } from '../src/types/army.ts';

test('All named sea regions have a navigable connection to the Atlantic', () => {
  for (const [i, [x, y]] of seaGrid.seeds.entries())
    assert.ok(Number.isFinite(seaDistance([-30, 40], [x, y])), seaGrid.names[i]);
  assert.ok(seaCourse([179, 1], [-179, 1]).length < 8);
});

test('Annexation changes ownership while temporary occupation changes control', () => {
  const region = { ownerId: 'A', controllerId: 'A', provinceIds: ['p', 'q'] } as State;
  const army = { control: { p: 'C' }, annexed: { p: 'B', q: 'B' } } as unknown as Army;
  assert.deepEqual(regionAuthority(region, army), {
    owners: [['B', 2]],
    controllers: [
      ['C', 1],
      ['B', 1],
    ],
  });
  assert.deepEqual(regionAuthority(region, army, 'p'), { owners: [['B', 1]], controllers: [['C', 1]] });
});
