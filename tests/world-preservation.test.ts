import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';

test('Reviewed upgraded map and coastal profile hashes stay synchronized', () => {
  const data = readFileSync(new URL('../public/world.json', import.meta.url));
  const digest = createHash('sha256').update(data).digest('hex');
  assert.equal(digest, 'f947570a99d044b0b2bfb1f12301cac5197b66db1610080ebd788a1497a00ac3');
  const profiles = JSON.parse(
    readFileSync(new URL('../public/construction-profiles.json', import.meta.url), 'utf8'),
  );
  assert.equal(profiles.worldSha256, digest);
  const world = JSON.parse(data.toString());
  const ids = new Set(world.provinces.map((p: { id: string }) => p.id));
  assert.ok(profiles.coastalProvinceIds.every((id: string) => ids.has(id)));
  assert.equal(new Set(profiles.coastalProvinceIds).size, profiles.coastalProvinceIds.length);
});
