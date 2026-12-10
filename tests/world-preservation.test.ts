import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';

test('Reviewed upgraded map and coastal profile hashes stay synchronized', () => {
  const data = readFileSync(new URL('../public/world.json', import.meta.url));
  const digest = createHash('sha256').update(data).digest('hex');
  assert.equal(digest, '3ef2aa932c513d0e14d6ec8fa3385ae1fcfed2345493b4f4e1e5e21fa366494e');
  const profiles = JSON.parse(
    readFileSync(new URL('../public/construction-profiles.json', import.meta.url), 'utf8'),
  );
  assert.equal(profiles.worldSha256, digest);
  const world = JSON.parse(data.toString());
  const canada = world.states.filter((state: { ownerId: string }) => state.ownerId === 'CAN');
  assert.equal(canada.length, 9);
  assert.ok(canada.every((state: { provinceIds: string[] }) => state.provinceIds.length >= 5));
  const ids = new Set(world.provinces.map((p: { id: string }) => p.id));
  assert.ok(profiles.coastalProvinceIds.every((id: string) => ids.has(id)));
  assert.equal(new Set(profiles.coastalProvinceIds).size, profiles.coastalProvinceIds.length);
});
