import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { addManchurianFront, startFront, frontOrders } from '../src/engine/manchurian-front.ts';
import { createConstructionContext } from '../src/engine/construction/context.ts';
import { createConstructionState } from '../src/engine/construction/state.ts';
import { initializeResources } from '../src/engine/resource-setup.ts';
import { battlefield, resolveCombatTick } from '../src/engine/army.ts';
import { restoreConstruction } from '../src/engine/construction/persistence.ts';
import { unitSupply } from '../src/engine/supply.ts';
const read = (name: string) =>
  JSON.parse(readFileSync(new URL('../public/' + name + '.json', import.meta.url), 'utf8'));
test('South Manchurian front starts at war with 3 and 15 corps and resolves a saved border encounter', () => {
  const world = addManchurianFront(read('world'), read('manchurian-front')),
    ctx = createConstructionContext(world, read('construction-profiles'));
  const state = startFront(initializeResources(createConstructionState(), ctx), ctx);
  assert.equal(state.army?.corps.filter((u) => u.nation === 'KIA').length, 3);
  assert.equal(state.army?.corps.filter((u) => u.nation === 'JPN').length, 15);
  assert.ok(state.resources?.nations.KIA.atWarWith.includes('JPN'));
  assert.ok(state.resources?.nations.JPN.atWarWith.includes('KIA'));
  const ongoing = frontOrders({ ...state, tick: 4 }, ctx, 'KIA');
  const battle = battlefield(ongoing, ctx, 'KIA-front-1');
  assert.equal(battle.left.units.length, 3);
  assert.ok(battle.right.units.length >= 1);
  const resolved = resolveCombatTick(ongoing, ctx);
  const defender = battle.left.units[0];
  const after = resolved.army!.corps.find((unit) => unit.id === defender.id)!;
  const damage = battle.hitLeft / battle.left.units.length;
  const equipmentLoss =
    damage * 0.2 * (unitSupply(ongoing, ctx, defender) <= 50 ? 2.5 : 1) + battle.left.excess;
  assert.ok(Math.abs(after.personnel! - ((defender.personnel ?? 100) - damage * 0.2 * 0.4)) < 1e-8);
  assert.ok(Math.abs(after.strength - (defender.strength - equipmentLoss * 0.4)) < 1e-8);
  assert.ok(resolved.army!.corps[0].org < 100);
  assert.equal(state.army!.corps[0].org, 100);
  assert.deepEqual(restoreConstruction(JSON.stringify(resolved), ctx).army, resolved.army);
});
