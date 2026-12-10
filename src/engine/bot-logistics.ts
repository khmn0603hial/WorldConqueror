import type { BotActionPlan } from '../types/ai';
import type { ConstructionContext, ConstructionState } from '../types/construction';
import { capitals, isSupplyHub, pathsFrom, supplyAccess, territory } from './railway.ts';
import { canConstruct } from './construction/rules.ts';
import { supplyField } from './supply.ts';

export function botLogistics(state: ConstructionState, context: ConstructionContext, nation: string) {
  if (!state.supply || !state.army) return [];
  const capital = state.army.capitals?.[nation] ?? capitals(context).get(nation);
  if (!capital || territory(state, context, capital) !== nation) return [];
  const locations = new Map<string, number>();
  for (const unit of state.army.corps) {
    if (unit.nation !== nation || territory(state, context, unit.location) !== nation) continue;
    locations.set(unit.location, (locations.get(unit.location) ?? 0) + 1);
  }
  if (!locations.size) return [];
  const supply = supplyField(state, context);
  const shortages = [...locations].filter(([id]) => id !== capital && (supply.get(id) ?? 0) < 65);
  if (!shortages.length) return [];
  const accessible = (id: string) => supplyAccess(state, context, nation, id);
  const reachable = pathsFrom(context, capital, accessible);
  const connected = pathsFrom(context, capital, accessible, state.supply.rails);
  const queued = new Set(
    state.queue
      .filter((job) => job.nationId === nation && job.buildingType === 'SUPPLY_DEPOT')
      .map((job) => job.provinceId),
  );
  const actions: BotActionPlan[] = [];
  for (const [id, divisions] of shortages) {
    const profile = context.profiles.get(id);
    if (!profile) continue;
    const candidates = [id, ...profile.neighborIds]
      .filter((site) => territory(state, context, site) === nation && reachable(site).length > 1)
      .map((site) => context.profiles.get(site)!);
    if (candidates.some((site) => queued.has(site.id))) continue;
    const score = 105 + (65 - (supply.get(id) ?? 0)) * 1.5 + Math.min(12, divisions) * 4;
    const disconnected = candidates.find(
      (site) => isSupplyHub(state, site) && !connected(site.id).length,
    );
    if (disconnected) {
      actions.push({
        kind: 'rail',
        from: capital,
        to: disconnected.id,
        score: score + 10,
        reason: '보급허브 철도 연결',
      });
      continue;
    }
    const site = candidates.find(
      (p) => !isSupplyHub(state, p) && canConstruct(state, context, nation, p.id, 'SUPPLY_DEPOT').ok,
    );
    if (site) {
      actions.push({
        kind: 'build',
        provinceId: site.id,
        building: 'SUPPLY_DEPOT',
        score,
        reason: '주둔 사단 보급 부족',
      });
    }
  }
  return actions;
}
