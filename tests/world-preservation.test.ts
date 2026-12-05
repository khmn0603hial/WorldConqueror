import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';

test('Reviewed upgraded map and coastal profile hashes stay synchronized', () => {
  const data = readFileSync(new URL('../public/world.json', import.meta.url));
  const digest = createHash('sha256').update(data).digest('hex');
  assert.equal(digest, 'ec6a1f6235dc34ddf152091d578366d2165fa34f15b15ab6dd3b0d5db1c3b489');
  const profiles = JSON.parse(
    readFileSync(new URL('../public/construction-profiles.json', import.meta.url), 'utf8'),
  );
  assert.equal(profiles.worldSha256, digest);
  const world = JSON.parse(data.toString());
  const ids = new Set(world.provinces.map((p: { id: string }) => p.id));
  assert.ok(profiles.coastalProvinceIds.every((id: string) => ids.has(id)));
  assert.equal(new Set(profiles.coastalProvinceIds).size, profiles.coastalProvinceIds.length);
});
