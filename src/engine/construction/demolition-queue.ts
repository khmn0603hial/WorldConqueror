import { supplyAccess } from '../railway.ts';
import type {
  BuildingType,
  ConstructionContext,
  ConstructionJob,
  ConstructionResult,
  ConstructionState,
} from '../../types/construction.ts';
import { BUILDING_CATALOG } from '../../data/buildings.ts';
import { provinceState } from './state.ts';
import { canConstruct } from './rules.ts';

export function demolitionTarget(
  state: ConstructionState,
  context: ConstructionContext,
  nationId: string,
  provinceId: string,
  target: string,
) {
  const profile = context.profiles.get(provinceId);
  if (!profile || profile.ownerId !== nationId) return null;
  const province = provinceState(state, context, provinceId);
  const factory = province.factorySlots.find((f) => f.id === target);
  if (factory) return { type: factory.type as BuildingType, cost: factory.costIC };
  if (target === 'INFRASTRUCTURE')
    return province.infrastructure > 1
      ? { type: 'INFRASTRUCTURE' as BuildingType, cost: BUILDING_CATALOG.INFRASTRUCTURE.costIC }
      : null;
  if (
    Object.hasOwn(province.works, target) &&
    province.works[target as keyof typeof province.works] > 0
  ) {
    const type = target as BuildingType;
    return { type, cost: BUILDING_CATALOG[type].costIC };
  }
  return null;
}
export function enqueueDemolition(
  state: ConstructionState,
  context: ConstructionContext,
  nationId: string,
  provinceId: string,
  target: string,
): ConstructionResult {
  const info = demolitionTarget(state, context, nationId, provinceId, target);
  if (!info) return { state, ok: false, reason: '철거할 자국 시설이 없습니다.' };
  if (
    state.queue.some(
      (j) => j.operation === 'demolish' && j.provinceId === provinceId && j.targetId === target,
    )
  )
    return { state, ok: false, reason: '이미 철거 대기 중입니다.' };
  return {
    ok: true,
    state: {
      ...state,
      nextId: state.nextId + 1,
      queue: [
        ...state.queue,
        {
          id: `job-${state.nextId}`,
          nationId,
          provinceId,
          buildingType: info.type,
          operation: 'demolish',
          targetId: target,
          investedIC: 0,
          totalCostIC: Math.max(20, Math.ceil(info.cost * 0.25)),
        },
      ],
    },
  };
}
export function canProgressJob(
  state: ConstructionState,
  context: ConstructionContext,
  job: ConstructionJob,
) {
  if (job.operation === 'rail')
    return job.railPaths?.every((p) => p.every((id) => supplyAccess(state, context, job.nationId, id)))
      ? { ok: true }
      : { ok: false, reason: '철도 경로 통행 불가' };
  if (job.operation === 'demolish')
    return demolitionTarget(state, context, job.nationId, job.provinceId, job.targetId ?? '')
      ? { ok: true }
      : { ok: false, reason: '철거 대상이 없어 취소 예정입니다.' };
  return canConstruct(state, context, job.nationId, job.provinceId, job.buildingType, false);
}
