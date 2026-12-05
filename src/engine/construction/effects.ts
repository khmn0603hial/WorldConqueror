import { getScienceModifiers } from '../science-tech.ts';
import { TRADE_LAWS } from '../../data/resources.ts';
import { tradeCivilianIC } from '../resources.ts';
import type { ConstructionContext, ConstructionState } from '../../types/construction.ts';
import { CONSTRUCTION_BALANCE as B } from '../../data/buildings.ts';
import { constructionIC, nationState, provinceState } from './state.ts';

export function nationalEffects(state: ConstructionState, nationId: string) {
  const nation = nationState(state, nationId);
  return {
    constructionIC: constructionIC(state, nationId),
    tradeFactories: tradeCivilianIC(state.resources, nationId),
    productionEfficiencyGrowthBonus: state.resources?.nations[nationId]
      ? TRADE_LAWS[state.resources.nations[nationId].law].production
      : 0,
    militaryLines: nation.buildingCounts.MILITARY_ARSENAL,
    syntheticPlants: nation.buildingCounts.SYNTHETIC_PLANT,
    steel: nation.steel,
    unemployment: nation.unemployment,
    creditIC: nation.creditIC,
  };
}
export function provinceEffects(
  state: ConstructionState,
  context: ConstructionContext,
  provinceId: string,
) {
  const profile = context.profiles.get(provinceId)!;
  const province = provinceState(state, context, provinceId);
  const count = (type: string) => province.factorySlots.filter((f) => f.type === type).length;
  const supply = [provinceId, ...profile.neighborIds].reduce((sum, id) => {
    if (context.profiles.get(id)?.ownerId !== profile.ownerId) return sum;
    return (
      sum +
      (state.provinces[id]?.factorySlots.filter((f) => f.type === 'SUPPLY_DEPOT').length ?? 0) *
        B.depotSupply
    );
  }, 0);
  return {
    productionMultiplier: count('POWER_STATION') ? 1.2 : 1,
    resourceMultiplier: 1 + count('HEAVY_SMELTER') * 0.5,
    supplyBonus: supply,
    defenseBonus: province.works.FORTIFICATIONS * 0.12,
    aircraftCapacity: province.works.AIRBASE * 200,
    radarRange: province.works.RADAR_TOWER
      ? 1 + (getScienceModifiers(state, profile.ownerId).radarRangeBonus ?? 0)
      : 0,
    flakLevel: province.works.FLAK_BATTERY,
    navalPortLevel: province.works.NAVAL_PORT,
    unrestRisk: province.unrestRisk,
  };
}
