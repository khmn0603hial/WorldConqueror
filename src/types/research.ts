import type { EquipmentType } from './production';

export type WeaponCategory = Exclude<EquipmentType, 'CONVOY'>;
export type ScienceBranch =
  | 'CONSTRUCTION_TECH'
  | 'INDUSTRY_TECH'
  | 'AGRICULTURE_SYNTH_TECH'
  | 'RADAR_TECH'
  | 'MOTOR_INFANTRY'
  | 'MOTOR_ARTILLERY'
  | 'LOGISTICS_TECH'
  | 'COMPUTING_NUCLEAR_TECH';

export interface ScienceModifiers {
  maxSlotsBonus: number;
  constructionSpeedBonus: number;
  bombingProtection: number;
  efficiencyCapBonus: number;
  efficiencyRetentionBonus: number;
  factoryOutputBonus: number;
  foodOutputBonus: number;
  syntheticOutputBonus: number;
  rationUseReduction: number;
  radarRangeBonus: number;
  interceptionBonus: number;
  surpriseBombingProtection: number;
  interceptionPenaltyReduction: number;
  targetingBonus: number;
  bomberInterceptBonus: number;
  researchSpeedBonus: number;
  encryptionBonus: number;
  decryptionBonus: number;
  intelligenceCombatBonus: number;
  atomicPrerequisite: number;
  strategicUnlock: number;
}
export interface ScienceTechNode {
  id: string;
  branch: ScienceBranch;
  tier: number;
  name: string;
  targetYear: number;
  baseDays: number;
  isBreakthrough: boolean;
  prerequisiteId: string | null;
  effects: Partial<ScienceModifiers>;
}
export interface ResearchSlot {
  id: string;
  progress: number;
}
export interface NationalResearch {
  slots: (ResearchSlot | null)[];
  unlockedTechLevel: Partial<Record<WeaponCategory, number>>;
  completed: string[];
  lastAssigned?: string;
  lastCompleted?: { id: string; tick: number };
}
