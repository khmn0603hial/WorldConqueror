import type {
  ConstructionContext,
  ConstructionState,
  ConstructionResult,
  WorkType,
} from '../../types/construction.ts';
import { BUILDING_CATALOG, CONSTRUCTION_BALANCE as B } from '../../data/buildings.ts';
import { nationState, provinceState, withEvent } from './state.ts';
import { damageProvinceInfrastructure } from './damage.ts';

export function demolishBuilding(
  state: ConstructionState,
  context: ConstructionContext,
  nationId: string,
  provinceId: string,
  target: string,
): ConstructionResult {
  const profile = context.profiles.get(provinceId);
  if (!profile || profile.ownerId !== nationId)
    return { state, ok: false, reason: '자국 시설만 철거할 수 있습니다.' };
  const province = provinceState(state, context, provinceId);
  if (target === 'INFRASTRUCTURE') return damageProvinceInfrastructure(state, context, provinceId, 1);
  const factory = province.factorySlots.find((f) => f.id === target);
  let next: ConstructionState;
  let name = '';
  if (factory) {
    const nation = nationState(state, nationId);
    const counts = { ...nation.buildingCounts };
    counts[factory.type]--;
    name = BUILDING_CATALOG[factory.type].name;
    next = {
      ...state,
      provinces: {
        ...state.provinces,
        [provinceId]: {
          ...province,
          factorySlots: province.factorySlots.filter((f) => f.id !== target),
        },
      },
      nations: {
        ...state.nations,
        [nationId]: {
          ...nation,
          buildingCounts: counts,
          steel: nation.steel + factory.costIC * B.demolitionSalvage,
          unemployment: Math.min(B.maxUnemployment, nation.unemployment + B.unemploymentPerFactory),
        },
      },
    };
  } else {
    const type = target as Exclude<WorkType, 'INFRASTRUCTURE'>;
    if (!Object.hasOwn(province.works, type) || province.works[type] < 1)
      return { state, ok: false, reason: '철거할 건물이 없습니다.' };
    name = BUILDING_CATALOG[type].name;
    next = {
      ...state,
      provinces: {
        ...state.provinces,
        [provinceId]: { ...province, works: { ...province.works, [type]: province.works[type] - 1 } },
      },
    };
  }
  return {
    ok: true,
    state: withEvent(next, {
      type: 'DEMOLITION',
      nationId,
      provinceId,
      count: 1,
      text: `${profile.name}: ${name} 철거`,
    }),
  };
}
