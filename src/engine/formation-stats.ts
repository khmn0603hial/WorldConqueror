import type { Formation } from '../types/formation';
import type { CorpsType } from '../types/army';
import { getEquipmentBaseStats } from './equipment-models.ts';
export const armorShare = (line: Formation['line']) =>
  line.filter((b) => b.weapon === 'ARMOR').length / Math.max(1, line.length);
export function formationType(type: CorpsType, line: Formation['line']): CorpsType {
  if (armorShare(line) > 0.5) return 'armor';
  return type === 'armor' ? 'infantry' : type;
}
export function formationStats(f: Formation) {
  let soft = 0,
    hard = 0,
    defense = 0,
    breakthrough = 0,
    armor = 0;
  for (const b of f.line) {
    const stats = getEquipmentBaseStats(b.weapon, b.level);
    soft += stats.attack;
    hard += stats.attack * (b.weapon === 'ARMOR' ? 1.4 : 0.24);
    defense += stats.defense;
    breakthrough += stats.breakthrough;
    if (b.weapon === 'ARMOR') armor++;
  }
  const mechanized = formationType(f.type, f.line) === 'mechanized';
  return {
    soft,
    hard,
    defense: defense * (mechanized ? 1.15 : 1),
    breakthrough: breakthrough * (mechanized ? 1.1 : 1),
    hardness: Math.min(0.8, (armor / Math.max(1, f.line.length)) * 0.8 + (mechanized ? 0.12 : 0)),
    density: f.line.length,
    men:
      f.line.reduce((sum, b) => sum + (b.weapon === 'INFANTRY_EQ' ? 2000 : 400), 0) +
      f.support.length * 60,
  };
}
