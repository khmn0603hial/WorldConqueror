import { BUILDING_CATALOG } from '../../data/buildings.ts';
import type { ConstructionContext, ConstructionState } from '../../types/construction.ts';
import { provinceState, nationState } from './state.ts';
import { getMaxAllowedSlots } from './rules.ts';
import { canProgressJob } from './demolition-queue.ts';
export function initializeFactoryEconomy(
  state: ConstructionState,
  context: ConstructionContext,
  targets: Record<string, number>,
): ConstructionState {
  if (state.factoryEconomyVersion === 1) return state;
  let next = {
    ...state,
    factoryEconomyVersion: 1 as const,
    provinces: { ...state.provinces },
    nations: { ...state.nations },
  };
  for (const [nation, target] of Object.entries(targets)) {
    const profiles = [...context.profiles.values()]
      .filter((p) => p.ownerId === nation)
      .sort((a, b) => Number(b.urbanTier === 'METROPOLIS') - Number(a.urbanTier === 'METROPOLIS'));
    let remaining = target;
    for (const profile of Array.from({ length: 10 }, () => profiles).flat()) {
      if (!remaining) break;
      const province = provinceState(next, context, profile.id);
      const reserved = next.queue.filter(
        (j) =>
          j.provinceId === profile.id &&
          j.operation !== 'demolish' &&
          BUILDING_CATALOG[j.buildingType].isSlotBuilding,
      ).length;
      const free =
        getMaxAllowedSlots(province, profile.urbanTier) - province.factorySlots.length - reserved;
      if (free <= 0) continue;
      const count = 1,
        owner = nationState(next, nation);
      const factories = Array.from({ length: count }, () => ({
        id: `factory-job-${next.nextId++}`,
        type: 'CIVILIAN_COMPLEX' as const,
        costIC: BUILDING_CATALOG.CIVILIAN_COMPLEX.costIC,
        completedAt: next.tick,
      }));
      next.provinces[profile.id] = {
        ...province,
        factorySlots: [...province.factorySlots, ...factories],
      };
      next.nations[nation] = {
        ...owner,
        buildingCounts: {
          ...owner.buildingCounts,
          CIVILIAN_COMPLEX: owner.buildingCounts.CIVILIAN_COMPLEX + count,
        },
      };
      remaining -= count;
    }
  }
  return next;
}
export function assignedFactories(
  state: ConstructionState,
  context: ConstructionContext,
  allocation = 1,
) {
  const available = new Map<string, number>();
  const result = new Map<string, number>();
  for (const job of state.queue) {
    if (!canProgressJob(state, context, job).ok) {
      result.set(job.id, 0);
      continue;
    }
    const remaining =
      available.get(job.nationId) ??
      Math.floor(
        nationState(state, job.nationId).buildingCounts.CIVILIAN_COMPLEX *
          Math.max(0, Math.min(1, allocation)),
      );
    const assigned = Math.min(15, job.factoryLimit ?? 15, remaining);
    result.set(job.id, assigned);
    available.set(job.nationId, remaining - assigned);
  }
  return result;
}
export function jobSpeed(
  state: ConstructionState,
  context: ConstructionContext,
  id: string,
  factories: number,
) {
  const job = state.queue.find((j) => j.id === id);
  if (!job || factories <= 0) return 0;
  const province = provinceState(state, context, job.provinceId);
  // Five IC per factory per day; four six-hour ticks. Infrastructure does not speed itself up.
  const infrastructure = job.buildingType === 'INFRASTRUCTURE' ? 1 : 1 + province.infrastructure * 0.15;
  return ((factories * 5) / 4) * infrastructure;
}
