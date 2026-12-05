import { CONSTRUCTION_BALANCE as B } from '../../data/buildings.ts';
import { economyAllocation, economySpeed } from '../economy.ts';
import { TRADE_LAWS } from '../../data/resources.ts';
import { seedFactories, industrialProfiles } from './initial-industry.ts';
import type { ConstructionContext, ConstructionState } from '../../types/construction.ts';
import { provinceState, nationState } from './state.ts';
import { canProgressJob } from './demolition-queue.ts';
export function initializeFactoryEconomy(
  state: ConstructionState,
  context: ConstructionContext,
  targets: Record<string, number>,
): ConstructionState {
  if (state.factoryEconomyVersion === 1) return state;
  let next: ConstructionState = { ...state, factoryEconomyVersion: 1 };
  for (const [nation, target] of Object.entries(targets))
    next = seedFactories(
      next,
      context,
      nation,
      'CIVILIAN_COMPLEX',
      Math.max(0, target - nationState(next, nation).buildingCounts.CIVILIAN_COMPLEX),
      industrialProfiles(context, nation),
      true,
    );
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
        Math.max(0, economyAllocation(state, context, job.nationId).available) *
          Math.max(0, Math.min(1, allocation)),
      );
    const assigned = Math.min(15, remaining);
    result.set(job.id, assigned);
    available.set(job.nationId, remaining - assigned);
  }
  return result;
}
export function infrastructureSpeedBonus(level: number, buildingType: string) {
  return buildingType === 'INFRASTRUCTURE' ? 0 : level * 15;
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
  // 0.5 IC per factory per day; four six-hour ticks. Infrastructure does not speed itself up.
  const infrastructure = 1 + infrastructureSpeedBonus(province.infrastructure, job.buildingType) / 100;
  const law = state.resources?.nations[job.nationId]?.law;
  return (
    factories *
    B.factoryICPerTick *
    infrastructure *
    (1 + (law ? TRADE_LAWS[law].construction : 0)) *
    economySpeed(state, job.nationId, job.buildingType)
  );
}
