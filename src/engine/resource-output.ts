import { getScienceModifiers } from './science-tech.ts';
import { assignedPeople } from './characters.ts';
import { RESOURCE_TYPES, TRADE_LAWS, emptyResources } from '../data/resources.ts';
import type {
  ResourceAmounts,
  ResourceGameState,
  ResourceType,
  ResourceProvince,
} from '../types/resources';
import { occupationEfficiency } from './occupation.ts';
function rawProvinceProduction(p: ResourceProvince, game: ResourceGameState, type: ResourceType) {
  const factories = game.construction.provinces[p.id]?.factorySlots ?? [];
  const count = (building: string) => factories.filter((f) => f.type === building).length;
  const science = getScienceModifiers(game.construction, p.controllerId);
  if (type === 'RATIONS' && p.location) {
    const [longitude, latitude] = p.location;
    const day = Math.floor(game.construction.tick / 4) + longitude / 360;
    const month = new Date(Date.UTC(1930, 0, 1) + day * 86_400_000).getUTCMonth();
    const winter = latitude >= 0 ? month === 11 || month < 2 : month >= 5 && month <= 7;
    const peak = latitude >= 0 ? 228 : 45;
    const summer = (1 + Math.cos((2 * Math.PI * (day - peak)) / 365.25)) / 2;
    const seasonality = Math.min(0.92, Math.abs(latitude) / 55);
    const yieldToday =
      (p.base[type] +
        count('FARM') *
          (p.rice ? 3 : 1) *
          (p.farmland ? 18 : 9) *
          (1 - seasonality + seasonality * summer ** 2)) *
      1.2 *
      (1 + (science.foodOutputBonus ?? 0)) *
      (winter ? 2 : 1);
    return winter && yieldToday > 0 ? Math.max(9, yieldToday) : yieldToday;
  }
  if (type === 'RATIONS') return p.base[type] * 1.2 * (1 + (science.foodOutputBonus ?? 0));
  if (type === 'OIL')
    return (
      (p.base[type] + count('SYNTHETIC_PLANT') * 8 * (1 + (science.syntheticOutputBonus ?? 0))) * 1.2
    );
  return p.base[type] * 1.2 * (1 + count('HEAVY_SMELTER') * 0.5);
}
export function provinceProduction(p: ResourceProvince, game: ResourceGameState, type: ResourceType) {
  return (
    rawProvinceProduction(p, game, type) *
    occupationEfficiency(game.construction, p.id, p.controllerId, p.stateId, p.cores)
  );
}
export function resourceOutputMultiplier(game: ResourceGameState, nationId: string) {
  const bonus = assignedPeople(game.construction, nationId).some((p) => p.role === 'minister') ? 1.1 : 1;
  return bonus / (1 + (game.construction.economy?.[nationId]?.inflation ?? 0) / 18);
}
export function domesticResources(nationId: string, game: ResourceGameState) {
  return allDomesticResources(game)[nationId] ?? { base: emptyResources(), bonus: emptyResources() };
}
export function exportCapacity(nationId: string, type: ResourceType, game: ResourceGameState) {
  const nation = game.resources.nations[nationId];
  if (!nation) return 0;
  const { base, bonus } = domesticResources(nationId, game);
  return (
    (base[type] + bonus[type]) *
    TRADE_LAWS[nation.law].exportShare *
    resourceOutputMultiplier(game, nationId)
  );
}
export function allDomesticResources(
  game: ResourceGameState,
): Record<string, { base: ResourceAmounts; bonus: ResourceAmounts }> {
  if (game.production) return game.production;
  const production: Record<string, ReturnType<typeof domesticResources>> = {};
  for (const p of Object.values(game.provinces)) {
    const totals = (production[p.controllerId] ??= { base: emptyResources(), bonus: emptyResources() });
    for (const type of RESOURCE_TYPES) {
      const yieldToday = provinceProduction(p, game, type);
      const base =
        type === 'RATIONS'
          ? yieldToday
          : p.base[type] *
            1.2 *
            occupationEfficiency(game.construction, p.id, p.controllerId, p.stateId, p.cores);
      totals.base[type] += base;
      totals.bonus[type] += yieldToday - base;
    }
  }
  return production;
}
