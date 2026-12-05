export const EQUIPMENT = [
  'INFANTRY_EQ',
  'ARTILLERY',
  'SUPPORT_EQ',
  'ARMOR',
  'FIGHTER',
  'BOMBER',
  'CONVOY',
] as const;
export const QUALITIES = ['CHEAP', 'STANDARD', 'ELITE'] as const;
export type EquipmentType = (typeof EQUIPMENT)[number];
export type QualityTier = (typeof QUALITIES)[number];
export interface ProductionLine {
  id: number;
  nationId: string;
  equipmentType: EquipmentType;
  quality: QualityTier;
  assignedFactories: number;
  efficiency: number;
  progressIC: number;
}
export interface ProductionState {
  nextId: number;
  lines: ProductionLine[];
  equipmentStockpile: Record<string, Partial<Record<`${EquipmentType}:${QualityTier}`, number>>>;
}
