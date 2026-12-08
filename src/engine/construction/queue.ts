import type {
  BuildingType,
  ConstructionContext,
  ConstructionResult,
  ConstructionState,
} from '../../types/construction.ts';
import { BUILDING_CATALOG, CONSTRUCTION_BALANCE as B } from '../../data/buildings.ts';
import { canConstruct } from './rules.ts';
import { nationState, withEvent } from './state.ts';

export function enqueueBuild(
  state: ConstructionState,
  context: ConstructionContext,
  nationId: string,
  provinceId: string,
  buildingType: BuildingType,
): ConstructionResult {
  const allowed = canConstruct(state, context, nationId, provinceId, buildingType);
  if (!allowed.ok) return { state, ...allowed };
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
          buildingType,
          investedIC: 0,
          totalCostIC: BUILDING_CATALOG[buildingType].costIC,
        },
      ],
    },
  };
}
export function cancelBuild(
  state: ConstructionState,
  nationId: string,
  jobId: string,
): ConstructionResult {
  const job = state.queue.find((j) => j.id === jobId && j.nationId === nationId);
  if (!job) return { state, ok: false, reason: '취소할 건설 명령이 없습니다.' };
  const nation = nationState(state, nationId),
    refund = job.investedIC * B.cancelRefund;
  const next = {
    ...state,
    queue: state.queue.filter((j) => j.id !== jobId),
    nations: { ...state.nations, [nationId]: { ...nation, creditIC: nation.creditIC + refund } },
  };
  return {
    ok: true,
    state: withEvent(next, {
      type: 'CANCEL',
      nationId,
      provinceId: job.provinceId,
      count: 1,
      text: `${job.operation === 'demolish' ? '철거 ' : ''}${job.operation === 'rail' ? '철도' : BUILDING_CATALOG[job.buildingType].name} 취소 · ${refund.toFixed(1)} IC 환불`,
    }),
  };
}
export function moveQueueItem(
  state: ConstructionState,
  nationId: string,
  jobId: string,
  direction: -1 | 1,
): ConstructionResult {
  const own = state.queue.filter((j) => j.nationId === nationId),
    from = own.findIndex((j) => j.id === jobId);
  const to = from + direction;
  if (from < 0 || to < 0 || to >= own.length)
    return { state, ok: false, reason: '더 이동할 수 없습니다.' };
  const queue = [...state.queue],
    a = queue.indexOf(own[from]),
    b = queue.indexOf(own[to]);
  [queue[a], queue[b]] = [queue[b], queue[a]];
  return { state: { ...state, queue }, ok: true };
}

/** Reserve to the current capacity, including existing queue reservations. */
export function enqueueMaxBuild(
  state: ConstructionState,
  context: ConstructionContext,
  nationId: string,
  provinceId: string,
  type: BuildingType,
): ConstructionResult {
  let next = state,
    count = 0;
  for (let i = 0; i < 100; i++) {
    const result = enqueueBuild(next, context, nationId, provinceId, type);
    if (!result.ok) return count ? { state: next, ok: true } : result;
    next = result.state;
    count++;
  }
  return { state: next, ok: true };
}
