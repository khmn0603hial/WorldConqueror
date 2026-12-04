import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';

test('Existing map stays byte-for-byte identical, including all cities, states, provinces and links', () => {
  const data = readFileSync(new URL('../public/world.json', import.meta.url));
  const digest = createHash('sha256').update(data).digest('hex');
  assert.equal(digest, '0a8581122b180053da9f135e899fc9f52e541a72c4c8342caf1e6d4db17c4b51');
  const profiles = JSON.parse(
    readFileSync(new URL('../public/construction-profiles.json', import.meta.url), 'utf8'),
  );
  assert.equal(profiles.worldSha256, digest);
  const world = JSON.parse(data.toString());
  const ids = new Set(world.provinces.map((p: { id: string }) => p.id));
  assert.ok(profiles.coastalProvinceIds.every((id: string) => ids.has(id)));
  assert.equal(new Set(profiles.coastalProvinceIds).size, profiles.coastalProvinceIds.length);
});
