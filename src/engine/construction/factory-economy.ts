import { getScienceModifiers } from '../science-tech.ts';
import { CONSTRUCTION_BALANCE as B } from '../../data/buildings.ts';
import { economyAllocation, economySpeed } from '../economy.ts';
import { TRADE_LAWS } from '../../data/resources.ts';
import { seedFactories, industrialProfiles } from './initial-industry.ts';
import type { ConstructionContext, ConstructionState } from '../../types/construction.ts';
import { provinceState, nationState } from './state.ts';
import { feeCost } from '../treasury.ts';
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
import { occupationEfficiency } from '../occupation.ts';
export function assignedFactories(
  state: ConstructionState,
  context: ConstructionContext,
  allocation = 1,
) {
  const available = new Map<string, number>();
  const balance = new Map<string, number>();
  const stopped = new Map<string, ReadonlySet<string>>();
  const result = new Map<string, number>();
  const controlled = context.resourceGeography?.provinces;
  const totals = new Map<string, number>();
  if (controlled && state.queue.length) {
    for (const province of Object.values(state.provinces)) {
      const profile = controlled[province.id];
      const id =
        state.army?.control[province.id] ?? state.army?.annexed?.[province.id] ?? profile?.controllerId;
      if (!id) continue;
      const count = province.factorySlots.filter(
        (factory) => factory.type === 'CIVILIAN_COMPLEX',
      ).length;
      if (count)
        totals.set(
          id,
          (totals.get(id) ?? 0) +
            count * occupationEfficiency(state, province.id, id, profile?.stateId, profile?.cores),
        );
    }
  }
  for (const job of state.queue) {
    if (!canProgressJob(state, context, job).ok) {
      result.set(job.id, 0);
      continue;
    }
    const remaining =
      available.get(job.nationId) ??
      Math.floor(
        Math.max(
          0,
          economyAllocation(
            state,
            context,
            job.nationId,
            controlled ? (totals.get(job.nationId) ?? 0) : undefined,
          ).available,
        ) * Math.max(0, Math.min(1, allocation)),
      );
    const stoppage = state.economy?.[job.nationId]?.workStoppage;
    if (stoppage && stoppage.until > state.tick && !stopped.has(job.nationId))
      stopped.set(
        job.nationId,
        new Set(context.politicalStates?.find((s) => s.id === stoppage.stateId)?.provinceIds),
      );
    const blocked = stopped.get(job.nationId)?.has(job.provinceId);
    const cash =
      balance.get(job.nationId) ?? state.resources?.nations[job.nationId]?.treasury ?? Infinity;
    const unitCost = feeCost(state, job.nationId, 'constructionUpkeep');
    const assigned = blocked ? 0 : Math.min(15, remaining, Math.floor((cash + 1e-9) / unitCost));
    balance.set(job.nationId, cash - unitCost * assigned);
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
  // 0.25 IC per factory per day; four six-hour ticks. Infrastructure does not speed itself up.
  const infrastructure = 1 + infrastructureSpeedBonus(province.infrastructure, job.buildingType) / 100;
  const law = state.resources?.nations[job.nationId]?.law;
  return (
    factories *
    B.factoryICPerTick *
    (job.operation === 'demolish' ? 2 : 1) *
    infrastructure *
    (1 + (law ? TRADE_LAWS[law].construction : 0)) *
    economySpeed(state, job.nationId, job.buildingType) *
    (1 + (getScienceModifiers(state, job.nationId).constructionSpeedBonus ?? 0))
  );
}
