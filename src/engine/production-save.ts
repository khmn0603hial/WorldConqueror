import { EQUIPMENT, QUALITIES, type ProductionState } from '../types/production.ts';
export function restoreProduction(
  raw: ProductionState,
  nations: Set<string>,
): ProductionState | undefined {
  if (!raw || !Array.isArray(raw.lines)) return;
  const ids = new Set<number>();
  const lines = raw.lines.slice(0, 500).filter((l) => {
    if (
      !l ||
      !nations.has(l.nationId) ||
      !EQUIPMENT.includes(l.equipmentType) ||
      !QUALITIES.includes(l.quality) ||
      !Number.isSafeInteger(l.id) ||
      l.id < 1 ||
      l.id > 1e9 ||
      ids.has(l.id) ||
      !Number.isSafeInteger(l.assignedFactories) ||
      l.assignedFactories < 0 ||
      !Number.isFinite(l.efficiency) ||
      l.efficiency < 0.1 ||
      l.efficiency > 1 ||
      !Number.isFinite(l.progressIC) ||
      l.progressIC < 0 ||
      l.progressIC > 100
    )
      return false;
    ids.add(l.id);
    return true;
  });
  const equipmentStockpile: ProductionState['equipmentStockpile'] = {};
  for (const id of nations) {
    const saved = raw.equipmentStockpile?.[id];
    if (!saved) continue;
    const stock = (equipmentStockpile[id] = {} as ProductionState['equipmentStockpile'][string]);
    for (const item of EQUIPMENT)
      for (const tier of QUALITIES) {
        const key = `${item}:${tier}` as const,
          count = saved[key];
        if (typeof count === 'number' && Number.isSafeInteger(count) && count >= 0) stock[key] = count;
      }
  }
  return { lines, nextId: Math.max(0, ...ids) + 1, equipmentStockpile };
}
