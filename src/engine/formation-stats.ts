import type { Formation } from '../types/formation';
import type { Army, CorpsType } from '../types/army';
import { getEquipmentBaseStats } from './equipment-models.ts';
export const armorShare = (line: Formation['line']) =>
  line.filter((b) => b.weapon === 'ARMOR').length / Math.max(1, line.length);
export function formationType(type: CorpsType, line: Formation['line']): CorpsType {
  if (!line.length) return type;
  const share = armorShare(line);
  if (share >= 0.5) return 'mechanized';
  return share > 0 ? 'mixed' : 'infantry';
}
export function normalizeArmyFormationTypes(army: Army): Army {
  const normalize = (formation: Formation) => {
    if (!Array.isArray(formation.line)) return formation;
    const type = formationType(formation.type, formation.line);
    return type === formation.type ? formation : { ...formation, type };
  };
  return {
    ...army,
    ...(army.formations && {
      formations: Object.fromEntries(
        Object.entries(army.formations).map(([nation, list]) => [nation, list.map(normalize)]),
      ),
    }),
    ...(army.training && {
      training: army.training.map((job) => ({ ...job, formation: normalize(job.formation) })),
    }),
    corps: army.corps.map((unit) => {
      if (!unit.formation) return unit;
      const formation = normalize(unit.formation);
      if (formation === unit.formation && formation.type === unit.type) return unit;
      return {
        ...unit,
        formation,
        type: formation.type,
        modelKey: JSON.stringify([formation.type, formation.line, formation.support]),
      };
    }),
  };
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
