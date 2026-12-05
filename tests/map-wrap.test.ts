import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MAP_WIDTH,
  normalizeX,
  getShortestDeltaX,
  getWrappedDistance,
  interpolateWrapped,
  wrappedSegment,
  withinWrappedRange,
} from '../src/utils/mapWrap.ts';
import { Camera } from '../src/render/camera.ts';

test('Cylinder math handles negative and multi-world coordinates and shortest movement', () => {
  assert.equal(MAP_WIDTH, 360);
  assert.equal(normalizeX(-1), 359);
  assert.equal(normalizeX(1081), 1);
  assert.equal(getShortestDeltaX(350, 10), 20);
  assert.equal(getShortestDeltaX(10, 350), -20);
  assert.equal(getWrappedDistance(350, 0, 10, 15), 25);
  assert.deepEqual(interpolateWrapped([350, 0], [10, 20], 0.5), [0, 10]);
  assert.deepEqual(wrappedSegment([350, 0], [10, 20]), [
    [350, 0],
    [370, 20],
  ]);
  assert.ok(withinWrappedRange([350, 0], [10, 15], 25));
  for (let from = -720; from < 720; from += 17)
    for (let to = -720; to < 720; to += 19) {
      assert.ok(Math.abs(getShortestDeltaX(from, to)) <= 180);
      assert.ok(
        Math.abs(getWrappedDistance(from, 2, to, 9) - getWrappedDistance(to, 9, from, 2)) < 1e-8,
      );
    }
});
test('Camera crosses many seams and clamps poles, including resize and zoom during drag', () => {
  const c = new Camera();
  c.resize(1600, 900);
  c.fitWorld();
  for (let i = 0; i < 300; i++) {
    c.pan(i % 2 ? -1700 : 2500, i % 3 ? 140 : -700);
    c.zoom(i % 2 ? 0.9 : 1.1, 800, 400);
    const x = (c.width / 2 - c.tx) / c.k;
    assert.ok(x >= -1e-8 && x < 360 + 1e-8);
    assert.ok(c.ty <= 1e-7);
    assert.ok(c.ty + 180 * c.k >= c.height - 1e-7);
  }
  c.resize(390, 844);
  c.zoom(0.0001);
  assert.ok(c.ty <= 1e-7);
  assert.ok(c.ty + 180 * c.k >= c.height - 1e-7);
});

test('Zoom stops at 10000 percent for map controls and direct focus', () => {
  const camera = new Camera();
  camera.resize(1600, 1000);
  camera.zoom(100000);
  assert.equal(camera.k / camera.baseScale, 100);
  camera.resize(390, 844);
  assert.equal(camera.k / camera.baseScale, 100);
  camera.focusPoint([0, 0], 10000);
  assert.equal(camera.k / camera.baseScale, 100);
});
