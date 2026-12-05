import type {
  BuildingType,
  ConstructionContext,
  ConstructionResult,
  ConstructionState,
} from '../../types/construction';
import { chargeFee, feeCost } from '../treasury.ts';
import { enqueueBuild, enqueueMaxBuild } from './queue.ts';
export function enqueuePaidBuild(
  state: ConstructionState,
  context: ConstructionContext,
  nation: string,
  provinceId: string,
  type: BuildingType,
  maximum: boolean,
): ConstructionResult {
  const price = feeCost(state, nation, 'construction');
  const budget = Math.floor(((state.resources?.nations[nation]?.treasury ?? Infinity) + 1e-9) / price);
  if (budget < 1)
    return { state, ok: false, reason: `건설 예약에 화폐 ${price.toFixed(1)}이 필요합니다.` };
  if (maximum && Number.isFinite(budget)) {
    let next = state;
    for (let i = 0; i < budget; i++) {
      const result = enqueueBuild(next, context, nation, provinceId, type);
      if (!result.ok) {
        if (i === 0) return result;
        break;
      }
      next = result.state;
    }
    const charged = chargeFee(next, nation, 'construction', next.queue.length - state.queue.length);
    return charged ? { state: charged, ok: true } : { state, ok: false, reason: '화폐 부족' };
  }
  const result = (maximum ? enqueueMaxBuild : enqueueBuild)(state, context, nation, provinceId, type);
  if (!result.ok) return result;
  const charged = chargeFee(
    result.state,
    nation,
    'construction',
    result.state.queue.length - state.queue.length,
  );
  return charged ? { state: charged, ok: true } : { state, ok: false, reason: '화폐 부족' };
}
