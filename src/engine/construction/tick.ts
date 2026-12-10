import { completeRail, migrateRailJobs } from '../railway.ts';
import { chargeFee } from '../treasury.ts';
import { assignedFactories, jobSpeed } from './factory-economy.ts';
import type {
  ConstructionContext,
  ConstructionState,
  SlotBuildingType,
  WorkType,
} from '../../types/construction.ts';
import { BUILDING_CATALOG, CONSTRUCTION_BALANCE as B } from '../../data/buildings.ts';
import { canProgressJob } from './demolition-queue.ts';
import { demolishBuilding } from './demolition.ts';
import { cancelBuild } from './queue.ts';
import { constructionIC, nationState, provinceState, withEvent } from './state.ts';

/** A six-hour tick advances at most one job per nation. Blocked heads keep their progress. */
export function processConstructionTick(
  state: ConstructionState,
  context: ConstructionContext,
  allocation = 1,
): ConstructionState {
  state = migrateRailJobs(state);
  let next: ConstructionState = { ...state, tick: state.tick + 1 };
  const assignments = assignedFactories(state, context, allocation);
  const active =
    state.factoryEconomyVersion === 1
      ? state.queue
      : state.queue.filter((j, i, a) => a.findIndex((x) => x.nationId === j.nationId) === i);
  for (const original of active) {
    const nationId = original.nationId;
    const job = next.queue.find((j) => j.id === original.id);
    if (!job) continue;
    if (!canProgressJob(next, context, job).ok) {
      if (job.operation === 'demolish') next = cancelBuild(next, nationId, job.id).state;
      continue;
    }
    const assigned = assignments.get(job.id) ?? 0;
    if (state.factoryEconomyVersion === 1 && !assigned) continue;
    if ((next.resources?.nations[nationId]?.treasury ?? Infinity) <= 0) continue;
    const paid = chargeFee(next, nationId, 'constructionUpkeep', assigned);
    if (!paid) continue;
    next = paid;
    const province = provinceState(next, context, job.provinceId);
    const nation = nationState(next, nationId);
    const budget =
      constructionIC(next, nationId) * Math.max(0, Math.min(1, allocation)) + nation.creditIC;
    const progress = Math.min(
      job.totalCostIC,
      job.investedIC +
        (state.factoryEconomyVersion === 1
          ? jobSpeed(state, context, job.id, assigned) + nation.creditIC
          : budget * (1 + B.infrastructureBonus * province.infrastructure)),
    );
    const work = job.operation === 'demolish' ? 0 : Math.max(0, progress - job.investedIC);
    next = {
      ...next,
      nations: {
        ...next.nations,
        [nationId]: {
          ...nation,
          creditIC: 0,
          unemployment: Math.max(0, nation.unemployment - work * B.constructionEmploymentPerIC),
        },
      },
      queue: next.queue.map((j) => (j.id === job.id ? { ...j, investedIC: progress } : j)),
    };
    if (progress < job.totalCostIC) continue;
    if (job.operation === 'rail') {
      next = {
        ...next,
        supply: completeRail(next, context, job.railPaths!),
        queue: next.queue.filter((j) => j.id !== job.id),
      };
      continue;
    }
    if (job.operation === 'demolish') {
      next = { ...next, queue: next.queue.filter((j) => j.id !== job.id) };
      next = demolishBuilding(next, context, nationId, job.provinceId, job.targetId!).state;
      continue;
    }
    const building = BUILDING_CATALOG[job.buildingType];
    const updated = {
      ...province,
      factorySlots: [...province.factorySlots],
      works: { ...province.works },
    };
    const owner = { ...nationState(next, nationId), buildingCounts: { ...nation.buildingCounts } };
    if (building.isSlotBuilding) {
      const type = job.buildingType as SlotBuildingType;
      updated.factorySlots.push({
        id: `factory-${job.id}`,
        type,
        costIC: job.totalCostIC,
        completedAt: next.tick,
      });
      owner.buildingCounts[type]++;
      if (type === 'CIVILIAN_COMPLEX')
        owner.unemployment = Math.max(
          0,
          owner.unemployment - B.unemploymentPerFactory * (state.factoryEconomyVersion === 1 ? 0.1 : 1),
        );
    } else if (job.buildingType === 'INFRASTRUCTURE') updated.infrastructure++;
    else updated.works[job.buildingType as Exclude<WorkType, 'INFRASTRUCTURE'>]++;
    next = {
      ...next,
      provinces: { ...next.provinces, [province.id]: updated },
      nations: { ...next.nations, [nationId]: owner },
      queue: next.queue.filter((j) => j.id !== job.id),
    };
    next = withEvent(next, {
      type: 'COMPLETE',
      nationId,
      provinceId: province.id,
      buildingType: building.id,
      count: 1,
      text: `${context.profiles.get(province.id)!.name}: ${building.name} 완공`,
    });
  }
  return next;
}

export function estimatedTicks(
  state: ConstructionState,
  context: ConstructionContext,
  jobId: string,
  allocation = 1,
): number | null {
  if (allocation <= 0) return null;
  const target = state.queue.find((job) => job.id === jobId);
  if (!target) return null;
  if (state.factoryEconomyVersion === 1) {
    const assigned = assignedFactories(state, context, allocation).get(jobId) ?? 0;
    const speed = jobSpeed(state, context, jobId, assigned);
    return speed > 0 ? Math.ceil((target.totalCostIC - target.investedIC) / speed) : null;
  }
  let ticks = 0;
  for (const job of state.queue.filter((job) => job.nationId === target.nationId)) {
    if (!canProgressJob(state, context, job).ok) return null;
    const province = provinceState(state, context, job.provinceId);
    ticks += Math.ceil(
      (job.totalCostIC - job.investedIC) /
        (constructionIC(state, job.nationId) *
          allocation *
          (1 + B.infrastructureBonus * province.infrastructure)),
    );
    if (job.id === jobId) return ticks;
  }
  return null;
}
