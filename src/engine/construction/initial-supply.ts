import type { ConstructionContext, ConstructionState, ProvinceProfile } from '../../types/construction';
import { seedFactories } from './initial-industry.ts';

export function startingEuropeanDepots(context: ConstructionContext) {
  const cities = [...context.profiles.values()]
    .filter((p) => p.europeanMetropolis && p.center)
    .sort((a, b) => a.center![0] - b.center![0] || a.id.localeCompare(b.id));
  const count = Math.round(cities.length / 3);
  const selected: ProvinceProfile[] = [];
  const owners = new Set<string>();
  const existingHub = (p: ProvinceProfile) => Number(!!p.portName || p.victoryPoints === 5);
  for (let i = 0; i < count; i++) {
    const west = Math.floor((i * cities.length) / count);
    const east = Math.floor(((i + 1) * cities.length) / count);
    const [site] = cities
      .slice(west, east)
      .sort(
        (a, b) =>
          Number(owners.has(a.ownerId)) - Number(owners.has(b.ownerId)) ||
          existingHub(a) - existingHub(b) ||
          (b.surrenderPopulation ?? 0) - (a.surrenderPopulation ?? 0) ||
          a.id.localeCompare(b.id),
      );
    selected.push(site);
    owners.add(site.ownerId);
  }
  return selected;
}

export function seedEuropeanDepots(
  state: ConstructionState,
  context: ConstructionContext,
): ConstructionState {
  if (state.europeSupplyVersion === 1) return state;
  let next = state;
  for (const site of startingEuropeanDepots(context)) {
    if (
      state.provinces[site.id]?.factorySlots.some((f) => f.type === 'SUPPLY_DEPOT') ||
      state.queue.some((j) => j.provinceId === site.id && j.buildingType === 'SUPPLY_DEPOT')
    )
      continue;
    next = seedFactories(next, context, site.ownerId, 'SUPPLY_DEPOT', 1, [site], true);
  }
  return { ...next, europeSupplyVersion: 1 };
}
