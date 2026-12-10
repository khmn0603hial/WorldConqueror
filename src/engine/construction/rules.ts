import { supplyAccess } from '../railway.ts';
import type {
  BuildingType,
  ConstructionContext,
  ConstructionState,
  ProvinceConstruction,
  UrbanTier,
  WorkType,
} from '../../types/construction.ts';
import { getScienceModifiers } from '../science-tech.ts';
import { BUILDING_CATALOG } from '../../data/buildings.ts';
import { provinceState } from './state.ts';

export const hardCap = (tier: UrbanTier, bonus = 0) =>
  Math.floor((tier === 'RURAL' ? 3 : tier === 'TOWN' ? 6 : 10) * (1 + bonus));
export const buildingLimit = (type: BuildingType, tier: UrbanTier, bonus = 0) => {
  const building = BUILDING_CATALOG[type];
  return building.isSlotBuilding && building.maxLevel > 1
    ? Math.max(building.maxLevel, hardCap(tier, bonus))
    : building.maxLevel;
};
export function getMaxAllowedSlots(
  province: Pick<ProvinceConstruction, 'infrastructure'>,
  tier: UrbanTier,
  bonus = 0,
): number {
  const infra = Number.isFinite(province.infrastructure)
    ? Math.max(1, Math.min(5, Math.floor(province.infrastructure)))
    : 1;
  const base =
    tier === 'RURAL' ? Math.min(3, Math.ceil(infra * 0.6)) : tier === 'TOWN' ? infra + 1 : infra * 2;
  return Math.floor(base * (1 + bonus));
}
export function buildingLevel(province: ProvinceConstruction, type: BuildingType) {
  if (type === 'INFRASTRUCTURE') return province.infrastructure;
  return BUILDING_CATALOG[type].isSlotBuilding
    ? province.factorySlots.filter((f) => f.type === type).length
    : province.works[type as Exclude<WorkType, 'INFRASTRUCTURE'>];
}
export function canConstruct(
  state: ConstructionState,
  context: ConstructionContext,
  nationId: string,
  provinceId: string,
  type: BuildingType,
  reserveQueue = true,
): { ok: boolean; reason?: string } {
  const profile = context.profiles.get(provinceId),
    building = BUILDING_CATALOG[type];
  if (!profile || !building) return { ok: false, reason: '알 수 없는 프로빈스 또는 건물입니다.' };
  if (
    type === 'SUPPLY_DEPOT'
      ? !supplyAccess(state, context, nationId, provinceId)
      : (state.army?.annexed?.[provinceId] ?? profile.ownerId) !== nationId
  )
    return { ok: false, reason: '자국 프로빈스에만 건설할 수 있습니다.' };
  const province = provinceState(state, context, provinceId);
  if (building.requires === 'coastal' && !profile.isCoastal)
    return { ok: false, reason: '해안 프로빈스가 아닙니다.' };
  if (building.requires === 'deposits' && !province.deposits.length)
    return { ok: false, reason: '자원 매장 정보가 없습니다.' };
  const queued = reserveQueue
    ? state.queue.filter(
        (j) => j.provinceId === provinceId && j.operation !== 'demolish' && j.operation !== 'rail',
      )
    : [];
  const reservedLevel = queued.filter((j) => j.buildingType === type).length;
  const bonus = getScienceModifiers(state, nationId).maxSlotsBonus;
  const maxLevel = buildingLimit(type, profile.urbanTier, bonus);
  if (buildingLevel(province, type) + reservedLevel >= maxLevel) {
    return { ok: false, reason: `최대 레벨/개수 ${maxLevel}에 도달했습니다. (예약 포함)` };
  }
  const reservedSlots = queued.filter((j) => BUILDING_CATALOG[j.buildingType].isSlotBuilding).length;
  if (
    building.isSlotBuilding &&
    province.factorySlots.length + reservedSlots >=
      getMaxAllowedSlots(province, profile.urbanTier, bonus)
  ) {
    return { ok: false, reason: '인프라 증설 선행 필요: 허용 슬롯이 가득 찼습니다. (예약 포함)' };
  }
  return { ok: true };
}
