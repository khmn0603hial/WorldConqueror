export const EQUIPMENT = [
  'INFANTRY_EQ',
  'ARTILLERY',
  'SUPPORT_EQ',
  'ARMOR',
  'FIGHTER',
  'BOMBER',
  'CONVOY',
] as const;
export type EquipmentType = (typeof EQUIPMENT)[number];
export interface ProductionLine {
  id: number;
  nationId: string;
  equipmentType: EquipmentType;
  modelLevel?: number;
  assignedFactories: number;
  requestedFactories?: number;
  efficiency: number;
  progressIC: number;
}
export interface ProductionState {
  nextId: number;
  lines: ProductionLine[];
  variantStockpile?: Record<string, Partial<Record<`${EquipmentType}:${number}`, number>>>;
  equipmentStockpile: Record<string, Partial<Record<EquipmentType, number>>>;
}
