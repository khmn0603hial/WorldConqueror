import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';

test('Reviewed upgraded map and coastal profile hashes stay synchronized', () => {
  const data = readFileSync(new URL('../public/world.json', import.meta.url));
  const digest = createHash('sha256').update(data).digest('hex');
  assert.equal(digest, '1ee24961c55422a8b7f35775356db06d49227a8d79d0f93c28a14dd2a569c6d9');
  const profiles = JSON.parse(
    readFileSync(new URL('../public/construction-profiles.json', import.meta.url), 'utf8'),
  );
  assert.equal(profiles.worldSha256, digest);
  const world = JSON.parse(data.toString());
  assert.ok(profiles.previousWorldSha256s.includes(world.metadata.memelDelineation.previousWorldSha256));
  const memel = world.states.find((state: { id: string }) => state.id === 'LIT-state-memel');
  assert.equal(memel.ownerId, 'LIT');
  assert.ok(memel.provinceIds.includes('LIT-state-0370-R001'));
  const canada = world.states.filter((state: { ownerId: string }) => state.ownerId === 'CAN');
  assert.equal(canada.length, 9);
  assert.ok(canada.every((state: { provinceIds: string[] }) => state.provinceIds.length >= 5));
  const ids = new Set(world.provinces.map((p: { id: string }) => p.id));
  assert.ok(profiles.coastalProvinceIds.every((id: string) => ids.has(id)));
  assert.equal(new Set(profiles.coastalProvinceIds).size, profiles.coastalProvinceIds.length);
});
