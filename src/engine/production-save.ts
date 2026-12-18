import { EQUIPMENT, type ProductionState } from '../types/production.ts';

const legacyCost = { CHEAP: 0.75, STANDARD: 1, ELITE: 1.3 };
type LegacyQuality = keyof typeof legacyCost;
const count = (value: number | undefined) =>
  typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? value : 0;

export function restoreProduction(
  raw: ProductionState,
  nations: Set<string>,
): ProductionState | undefined {
  if (!raw || !Array.isArray(raw.lines)) return;
  const ids = new Set<number>();
  const lines = raw.lines.slice(0, 500).flatMap((line) => {
    const l = line as (typeof line & { quality?: LegacyQuality }) | undefined;
    if (
      !l ||
      !nations.has(l.nationId) ||
      !EQUIPMENT.includes(l.equipmentType) ||
      (l.quality !== undefined && !Object.hasOwn(legacyCost, l.quality)) ||
      !Number.isSafeInteger(l.id) ||
      l.id < 1 ||
      l.id > 1e9 ||
      ids.has(l.id) ||
      !Number.isSafeInteger(l.assignedFactories) ||
      l.assignedFactories < 0 ||
      !Number.isFinite(l.efficiency) ||
      l.efficiency < 0.1 ||
      l.efficiency > 1.7 + 1e-9 ||
      (l.modelLevel !== undefined &&
        (!Number.isInteger(l.modelLevel) || l.modelLevel < 1 || l.modelLevel > 10)) ||
      !Number.isFinite(l.progressIC) ||
      l.progressIC < 0 ||
      l.progressIC > 100
    )
      return [];
    ids.add(l.id);
    const { quality, requestedFactories, ...rest } = l;
    return [
      {
        ...rest,
        ...(count(requestedFactories) > rest.assignedFactories ? { requestedFactories } : {}),
        progressIC: quality ? l.progressIC / legacyCost[quality] : l.progressIC,
      },
    ];
  });
  const equipmentStockpile: ProductionState['equipmentStockpile'] = {};
  const variantStockpile: NonNullable<ProductionState['variantStockpile']> = {};
  for (const id of nations) {
    const source = raw.equipmentStockpile?.[id] as Record<string, number> | undefined;
    const variants = raw.variantStockpile?.[id] as Record<string, number> | undefined;
    if (!source) continue;
    const stock: ProductionState['equipmentStockpile'][string] = {};
    const models: NonNullable<ProductionState['variantStockpile']>[string] = {};
    for (const type of EQUIPMENT) {
      const suffixes = ['', ...Object.keys(legacyCost).map((quality) => `:${quality}`)];
      for (const suffix of suffixes) {
        const key = type + suffix;
        let remaining = count(source[key]);
        if (!remaining) continue;
        stock[type] = (stock[type] ?? 0) + remaining;
        for (let level = 10; level >= 1 && remaining > 0; level--) {
          const model = `${type}:${level}` as const;
          const amount = Math.min(remaining, count(variants?.[`${key}:${level}`]));
          if (amount) models[model] = (models[model] ?? 0) + amount;
          remaining -= amount;
        }
      }
    }
    equipmentStockpile[id] = stock;
    variantStockpile[id] = models;
  }
  return { lines, nextId: Math.max(0, ...ids) + 1, equipmentStockpile, variantStockpile };
}
