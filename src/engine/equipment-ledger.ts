import type { EquipmentType, ProductionState } from '../types/production';

export type Model = `${EquipmentType}:${number}`;

export function equipmentLedger(production: ProductionState, nation: string) {
  const totals = { ...production.equipmentStockpile[nation] };
  const models = { ...production.variantStockpile?.[nation] };
  function available(key: Model) {
    const [type, level] = key.split(':') as [EquipmentType, string];
    const recorded = Object.entries(models).reduce(
      (sum, [id, value]) => sum + (id.startsWith(type + ':') ? (value ?? 0) : 0),
      0,
    );
    const total = totals[type] ?? 0;
    const legacy = level === '1' ? Math.max(0, total - recorded) : 0;
    return Math.max(0, Math.min(total, (models[key] ?? 0) + legacy));
  }
  return {
    available,
    add(key: Model, count: number) {
      const type = key.split(':')[0] as EquipmentType;
      totals[type] = (totals[type] ?? 0) + count;
      models[key] = (models[key] ?? 0) + count;
    },
    take(key: Model, count: number) {
      const type = key.split(':')[0] as EquipmentType;
      const total = totals[type] ?? 0;
      const exact = models[key] ?? 0;
      if (available(key) < count) return false;
      totals[type] = total - count;
      models[key] = Math.max(0, exact - count);
      return true;
    },
    result: (): ProductionState => ({
      ...production,
      equipmentStockpile: { ...production.equipmentStockpile, [nation]: totals },
      variantStockpile: { ...production.variantStockpile, [nation]: models },
    }),
  };
}
