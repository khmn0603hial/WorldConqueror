import assert from 'node:assert/strict';
import test from 'node:test';
import { LiveTicks, TICK_TIMEOUT_MS } from '../src/store/live-ticks.ts';
import { createConstructionState } from '../src/engine/construction/state.ts';
import { groupDivisionCounters } from '../src/render/division-counter-groups.ts';
import type { Corps } from '../src/types/army.ts';

test('A silent tick worker is replaced and late results cannot overwrite the retry', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const workers: FakeWorker[] = [];
  class FakeWorker {
    messages: unknown[] = [];
    terminated = false;
    onmessage?: (event: { data: object }) => void;
    constructor() {
      workers.push(this);
    }
    postMessage(message: unknown) {
      this.messages.push(message);
    }
    terminate() {
      this.terminated = true;
    }
  }
  Object.defineProperty(globalThis, 'Worker', { value: FakeWorker, configurable: true });
  t.after(() => Reflect.deleteProperty(globalThis, 'Worker'));

  const context = { profiles: new Map() };
  const initial = createConstructionState();
  const results: unknown[] = [];
  const ticks = new LiveTicks(context, () => {
    assert.fail('A stalled or rejected tick must not run synchronously');
  });
  const commit = (value: unknown) => results.push(value);
  ticks.request(initial, 'GER', commit);
  t.mock.timers.tick(TICK_TIMEOUT_MS);
  assert.equal(workers[0].terminated, true);
  assert.deepEqual(results, []);
  const withOrder = { ...initial };
  ticks.request(withOrder, 'GER', commit);
  assert.deepEqual(workers[1].messages, [{ state: withOrder, context, player: 'GER' }]);
  workers[0].onmessage?.({ data: { patch: { tick: 99 } } });
  workers[1].onmessage?.({ data: { patch: { tick: 1 } } });
  assert.deepEqual(results, [{ state: { ...withOrder, tick: 1 } }]);

  ticks.request(withOrder, 'GER', commit);
  workers[1].onmessage?.({ data: { error: 'engine error' } });
  assert.equal(workers[1].terminated, true);
  assert.deepEqual(results.at(-1), { error: 'engine error' });
});

test('Zoomed-out counters group nearby mixed divisions, without combining nations', () => {
  const division = (id: number, location: string, nation = 'GER', type: Corps['type'] = 'infantry') =>
    ({ id, location, nation, type }) as Corps;
  const positions = new Map([
    ['east', [50, 5]],
    ['near', [53, 8]],
    ['far', [220, 15]],
  ] as const);
  const units = [
    division(1, 'east'),
    division(2, 'near', 'GER', 'armor'),
    division(3, 'near', 'POL'),
    division(4, 'far'),
  ];
  const groups = groupDivisionCounters(units, (id) => positions.get(id as 'near')!);
  assert.deepEqual(
    groups.map((group) => group.units.map((unit) => unit.id)),
    [[1, 2], [3], [4]],
  );
  assert.equal(groups[0].mixed, true);
});
