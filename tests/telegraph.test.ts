import test from 'node:test';
import assert from 'node:assert/strict';
import { telegraphSpeed, TELEGRAPH_STEP_ANGLE } from '../src/ui/time-telegraph.ts';
test('The telegraph reaches every numbered sector, including both endpoints', () => {
  for (let speed = 1; speed <= 5; speed++) {
    const angle = ((speed - 3) * TELEGRAPH_STEP_ANGLE * Math.PI) / 180;
    assert.equal(telegraphSpeed(Math.sin(angle) * 60, -Math.cos(angle) * 60), speed);
  }
  assert.equal(telegraphSpeed(70, -8), 5);
  assert.equal(telegraphSpeed(-70, -8), 1);
});
