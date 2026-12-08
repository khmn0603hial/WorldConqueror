import { EQUIPMENT_NAMES } from '../data/equipmentNames.ts';
import type { WeaponCategory } from '../types/research';

export const WEAPON_YEARS = [1930, 1932, 1934, 1936, 1938, 1939, 1941, 1942, 1943, 1945] as const;
const tankSpeeds = [5, 5.5, 6, 11, 11.1, 10.9, 11.3, 10.7, 11.4, 10.6];
export const tankSpeedKmh = (level: number) =>
  tankSpeeds[Math.max(0, Math.min(9, Math.floor(level) - 1))];
export const RESEARCH_WEAPONS = Object.keys(EQUIPMENT_NAMES) as WeaponCategory[];
export const weaponLabels: Record<WeaponCategory, string> = {
  INFANTRY_EQ: '보병 장비',
  ARTILLERY: '야포',
  SUPPORT_EQ: '지원 장비',
  ARMOR: '전차',
  FIGHTER: '전투기',
  BOMBER: '폭격기',
};
const stats: Record<
  WeaponCategory,
  [attack: number, defense: number, breakthrough: number, cost: number]
> = {
  INFANTRY_EQ: [3, 5, 1, 2],
  ARTILLERY: [8, 3, 1, 4],
  SUPPORT_EQ: [1, 5, 2, 3],
  ARMOR: [10, 6, 9, 10],
  FIGHTER: [8, 6, 3, 12],
  BOMBER: [11, 4, 5, 18],
};
export function getEquipmentDisplayName(nationId: string, category: WeaponCategory, level: number) {
  const aliases: Record<string, keyof typeof EQUIPMENT_NAMES.INFANTRY_EQ> = {
    GBR: 'UK',
    UK: 'UK',
    JPN: 'JAP',
    JAP: 'JAP',
    USA: 'USA',
    FRA: 'FRA',
    GER: 'GER',
    SOV: 'SOV',
  };
  const table = EQUIPMENT_NAMES[category];
  return table[aliases[nationId] ?? 'GENERIC'][Math.max(0, Math.min(9, Math.floor(level) - 1))];
}
export function getEquipmentBaseStats(category: WeaponCategory, level: number) {
  const [attack, defense, breakthrough, cost] = stats[category];
  const step = Math.max(0, Math.min(9, level - 1));
  return {
    attack: Math.round(attack * (1 + step * 0.15) * 10) / 10,
    defense: Math.round(defense * (1 + step * 0.12) * 10) / 10,
    breakthrough: Math.round(breakthrough * (1 + step * 0.16) * 10) / 10,
    costIC: Math.round(cost * (1 + step * 0.09) * 10) / 10,
  };
}
