import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createHash } from 'node:crypto';
import { restoreRhineAdjacency } from '../src/engine/rhine-adjacency.ts';
import { borderSections, frontage } from '../src/engine/front-plans.ts';
import { createConstructionState } from '../src/engine/construction/state.ts';
import { extendTrace } from '../src/ui/front-trace.ts';
import type { ConstructionContext } from '../src/types/construction';
const world = JSON.parse(fs.readFileSync('public/world.json', 'utf8'));
const review = JSON.parse(fs.readFileSync('data/topology-review.json', 'utf8'));
function stable(x: unknown): unknown {
  return Array.isArray(x)
    ? x.map(stable)
    : x && typeof x === 'object'
      ? Object.fromEntries(
          Object.keys(x)
            .sort()
            .map((k) => [k, stable((x as Record<string, unknown>)[k])]),
        )
      : x;
}
const digest = (x: unknown) =>
  createHash('sha256')
    .update(JSON.stringify(stable(x)))
    .digest('hex');
const fields = (rows: Record<string, unknown>[], keys: string[]) =>
  rows
    .map((row) => Object.fromEntries(keys.map((k) => [k, row[k]])))
    .sort((a, b) => String(a.id).localeCompare(String(b.id), 'en'));
test('Topology repair retains all saved province identities, city positions and country borders', () => {
  const retired = world.metadata.odessaSimplification?.retiredProvinces ?? [];
  const added = world.provinces.filter((p: { id: string }) => p.id.endsWith('-memel-cut'));
  const original = [...world.provinces, ...retired]
    .filter((p) => !/-[EB]\d+$|-memel-cut$/.test(p.id))
    .map((p) => (p.id === 'LIT-state-0370-R001' ? { ...p, name: '리투아니아 4주 1' } : p));
  assert.equal(original.length, review.preservedProvinces);
  assert.equal(
    digest(fields(original, ['id', 'ownerId', 'controllerId', 'cityId', 'isCapital', 'name'])),
    review.provinceIdentitySha256,
  );
  assert.equal(
    digest(fields(world.cities, ['id', 'name', 'ownerId', 'coordinate', 'mapCoordinate', 'provinceId'])),
    review.cityIdentitySha256,
  );
  assert.equal(digest(fields(world.countries, ['id', 'geometry'])), review.countryBordersSha256);
  const profiles = JSON.parse(fs.readFileSync('public/construction-profiles.json', 'utf8'));
  assert.ok(
    [profiles.previousWorldSha256, ...(profiles.previousWorldSha256s ?? [])].includes(
      review.inputWorldSha256,
    ),
  );
  assert.equal(
    world.states.length,
    review.states + (world.metadata.canadaSubdivision?.states ?? 3) - 3 + 1,
  );
  assert.equal(world.provinces.length + retired.length, review.provinces + added.length);
  assert.ok(world.metadata.topologyRepair.enlargedProvinces.every((p) => p.after > p.before));
});

test('Alsace–Lorraine and Baden share one selectable frontier from either side', () => {
  const restored = restoreRhineAdjacency(world);
  assert.equal(restoreRhineAdjacency(restored), restored);
  const provinces = new Map(restored.provinces.map((p) => [p.id, p]));
  const context = { profiles: provinces } as unknown as ConstructionContext;
  const changed = restored.provinces.filter((p, i) => p !== world.provinces[i]);
  assert.equal(
    changed.reduce(
      (count, p) =>
        count + p.neighborIds.length - world.provinces.find((old) => old.id === p.id).neighborIds.length,
      0,
    ),
    6,
  );
  for (const p of changed)
    for (const id of p.neighborIds) assert.ok(provinces.get(id)?.neighborIds.includes(p.id));
  for (const [nation, opponent, start, end] of [
    ['FRA', 'GER', 'FRA-state-0062-R010', 'FRA-state-0061-R006'],
    ['GER', 'FRA', 'GER-state-0020-R017', 'GER-state-0020-R008'],
  ]) {
    const border = frontage(createConstructionState(), context, nation).get(opponent)!;
    assert.equal(borderSections(context, border).length, 1);
    const traced = extendTrace([start], end, border, (id) => provinces.get(id)!.neighborIds);
    assert.equal(traced.at(-1), end);
    assert.ok(traced.length > 2);
  }
});
