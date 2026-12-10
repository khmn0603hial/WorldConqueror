import type { BotActionPlan } from '../types/ai';
import type { ConstructionContext, ConstructionState } from '../types/construction';
import { capitals, edgeKey, isSupplyHub, railPlan, territory } from './railway.ts';
import { supplyField } from './supply.ts';

export function botLogistics(state: ConstructionState, context: ConstructionContext, nation: string) {
  if (!state.supply || !state.army) return [];
  const capital = state.army.capitals?.[nation] ?? capitals(context).get(nation);
  if (!capital || territory(state, context, capital) !== nation) return [];
  const locations = new Set(
    state.army.corps.filter((unit) => unit.nation === nation).map((unit) => unit.location),
  );
  if (!locations.size) return [];
  const supply = supplyField(state, context);
  const actions: BotActionPlan[] = [];
  for (const id of locations) {
    const profile = context.profiles.get(id);
    if (!profile || territory(state, context, id) !== nation || (supply.get(id) ?? 0) >= 45) continue;
    const [path] = railPlan(state, context, nation, [capital, id]);
    if (!path) continue;
    if (!isSupplyHub(state, profile)) {
      actions.push({
        kind: 'build',
        provinceId: id,
        building: 'SUPPLY_DEPOT',
        score: 155,
        reason: '주둔 사단 보급 부족',
      });
    } else if (path.some((site, i) => i > 0 && !state.supply!.rails[edgeKey(path[i - 1], site)])) {
      actions.push({ kind: 'rail', from: capital, to: id, score: 156, reason: '보급허브 철도 연결' });
    }
  }
  return actions;
}
