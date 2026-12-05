import { getEquipmentDisplayName, weaponLabels } from '../engine/equipment-models';
import { techLevel } from '../engine/research';
import type { ConstructionState } from '../types/construction';
import type { EquipmentType, ProductionState } from '../types/production';
import { QUALITIES } from '../types/production';

export function currentModel(state: ConstructionState, id: string, category: EquipmentType) {
  return category === 'CONVOY' ? 1 : techLevel(state, id, category);
}
export function modelLabel(id: string, category: EquipmentType, level: number) {
  return category === 'CONVOY'
    ? '수송선'
    : `${getEquipmentDisplayName(id, category, level)} · Lv.${level}`;
}
export function equipmentCategoryLabel(category: EquipmentType) {
  return category === 'CONVOY' ? '수송선' : weaponLabels[category];
}
export function inventoryByModel(
  production: ProductionState | undefined,
  id: string,
  type: EquipmentType,
) {
  const totals = production?.equipmentStockpile[id];
  const variants = production?.variantStockpile?.[id];
  if (!totals) return [];
  const rows = Array.from({ length: 10 }, (_, i) => {
    const level = i + 1;
    const count = QUALITIES.reduce(
      (sum, quality) => sum + (variants?.[`${type}:${quality}:${level}`] ?? 0),
      0,
    );
    return { level, count };
  });
  const all = QUALITIES.reduce((sum, quality) => sum + (totals[`${type}:${quality}`] ?? 0), 0);
  rows[0].count += Math.max(0, all - rows.reduce((sum, row) => sum + row.count, 0));
  return rows.filter((row) => row.count > 0);
}
