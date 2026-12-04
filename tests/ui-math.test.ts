import test from 'node:test';
import assert from 'node:assert/strict';
import { wheelPixels } from '../src/utils/wheel.ts';
import { supplyPosition } from '../src/render/supply-marker.ts';
test('Wheel delta modes normalize and bound fast hardware events', () => {
  assert.equal(wheelPixels(12000, 0, 36), 36);
  assert.equal(wheelPixels(-12000, 0, 36), -36);
  assert.equal(wheelPixels(1, 1), 7.2);
  assert.equal(wheelPixels(0, 0), 0);
  assert.ok(Math.abs(wheelPixels(20, 0)) < Math.abs(wheelPixels(40, 0)));
});
test('Supply badge avoids all industrial circles and the screen boundary', () => {
  const circles = [
    { id: 'a', x: 50, y: 50, radius: 22 },
    { id: 'b', x: 85, y: 50, radius: 15 },
    { id: 'c', x: 50, y: 85, radius: 15 },
  ];
  const at = supplyPosition(circles[0], circles, 160, 160);
  assert.ok(at);
  for (const c of circles) assert.ok(Math.hypot(at.x - c.x, at.y - c.y) > c.radius + 11);
  assert.ok(at.x >= 8 && at.y >= 8 && at.x <= 152 && at.y <= 152);
});
