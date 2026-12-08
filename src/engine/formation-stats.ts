import type { Formation } from '../types/formation';
import { getEquipmentBaseStats } from './equipment-models.ts';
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
  const mechanized = f.type === 'mechanized';
  return {
    soft,
    hard,
    defense: defense * (mechanized ? 1.15 : 1),
    breakthrough: breakthrough * (mechanized ? 1.1 : 1),
    hardness: Math.min(0.8, (armor / Math.max(1, f.line.length)) * 0.8 + (mechanized ? 0.12 : 0)),
    density: f.line.length,
    men: f.line.length * 400 + f.support.length * 60,
  };
}
