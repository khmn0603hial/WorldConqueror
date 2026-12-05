import { getScienceModifiers } from '../science-tech.ts';
import type {
  ConstructionContext,
  ConstructionResult,
  ConstructionState,
} from '../../types/construction.ts';
import { CONSTRUCTION_BALANCE as B } from '../../data/buildings.ts';
import { getMaxAllowedSlots } from './rules.ts';
import { nationState, provinceState, withEvent } from './state.ts';

export function enforceInfrastructureCap(
  state: ConstructionState,
  context: ConstructionContext,
  provinceId: string,
): ConstructionState {
  const profile = context.profiles.get(provinceId);
  if (!profile) return state;
  const province = provinceState(state, context, provinceId);
  const maximum = getMaxAllowedSlots(
    province,
    profile.urbanTier,
    getScienceModifiers(state, profile.ownerId).maxSlotsBonus,
  );
  const demolished = province.factorySlots.slice(maximum);
  if (!demolished.length) return state;
  const nation = nationState(state, profile.ownerId),
    counts = { ...nation.buildingCounts };
  for (const factory of demolished) counts[factory.type]--;
  const salvage = demolished.reduce((sum, factory) => sum + factory.costIC * B.demolitionSalvage, 0);
  const next = {
    ...state,
    provinces: {
      ...state.provinces,
      [provinceId]: {
        ...province,
        factorySlots: province.factorySlots.slice(0, maximum),
        unrestRisk: Math.min(1, province.unrestRisk + demolished.length * B.unrestPerDemolition),
      },
    },
    nations: {
      ...state.nations,
      [profile.ownerId]: {
        ...nation,
        buildingCounts: counts,
        steel: nation.steel + salvage,
        unemployment: Math.min(
          B.maxUnemployment,
          nation.unemployment + demolished.length * B.unemploymentPerFactory,
        ),
      },
    },
  };
  return withEvent(next, {
    type: 'DEMOLITION',
    nationId: profile.ownerId,
    provinceId,
    count: demolished.length,
    text: `[긴급] ${profile.name} 기반시설 Lv.${province.infrastructure}: 산업단지 ${demolished.length}개 강제 철거 · 철강 ${salvage.toFixed(0)} 회수`,
  });
}

/** External combat/politics systems call this hook; it does not alter geographic definitions. */
export function damageProvinceInfrastructure(
  state: ConstructionState,
  context: ConstructionContext,
  provinceId: string,
  amount: number,
): ConstructionResult {
  const profile = context.profiles.get(provinceId);
  if (!profile || !Number.isFinite(amount) || amount <= 0 || !Number.isInteger(amount)) {
    return { state, ok: false, reason: '유효한 기반시설 피해량이 아닙니다.' };
  }
  const province = provinceState(state, context, provinceId);
  const level = Math.max(1, province.infrastructure - amount);
  if (level === province.infrastructure)
    return { state, ok: false, reason: '기반시설이 최저 레벨입니다.' };
  let next = {
    ...state,
    provinces: { ...state.provinces, [provinceId]: { ...province, infrastructure: level } },
  };
  next = withEvent(next, {
    type: 'DAMAGE',
    nationId: profile.ownerId,
    provinceId,
    count: amount,
    text: `${profile.name} 기반시설 손상: Lv.${province.infrastructure} → ${level}`,
  });
  return { ok: true, state: enforceInfrastructureCap(next, context, provinceId) };
}
