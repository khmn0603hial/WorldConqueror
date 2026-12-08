import { basicFormation, equipmentNeeds } from './recruitment.ts';
import { formationStats } from './formation-stats.ts';
import type { ConstructionState } from '../types/construction';
import type { EquipmentType } from '../types/production';

export function disbandDivisions(s: ConstructionState, nation: string, ids: Set<number>) {
  const army = s.army;
  if (!army) return s;
  const removed = army.corps.filter((u) => u.nation === nation && ids.has(u.id));
  if (!removed.length) return s;
  const production = s.production ?? {
    nextId: 1,
    lines: [],
    equipmentStockpile: {},
    variantStockpile: {},
  };
  const totals = { ...production.equipmentStockpile[nation] },
    models = { ...production.variantStockpile?.[nation] };
  let freed = 0;
  for (const u of removed) {
    const f = u.formation ?? { ...basicFormation(), support: u.support };
    const strength = Math.min(1, Math.max(0, u.strength / 100));
    for (const [model, need] of equipmentNeeds(f)) {
      const count = Math.floor(need * strength),
        type = model.split(':')[0] as EquipmentType;
      totals[type] = (totals[type] ?? 0) + count;
      models[model] = (models[model] ?? 0) + count;
    }
    if (u.manpowerReserved) freed += Math.floor(formationStats(f).men * strength);
  }
  const corps = army.corps.filter((u) => !removed.includes(u));
  const groups = army.groups?.filter(
    (g) => g.nation !== nation || corps.some((u) => u.group === g.id && u.nation === nation),
  );
  const r = s.resources,
    current = r?.nations[nation];
  return {
    ...s,
    army: { ...army, corps, groups },
    production: {
      ...production,
      equipmentStockpile: { ...production.equipmentStockpile, [nation]: totals },
      variantStockpile: { ...production.variantStockpile, [nation]: models },
    },
    resources:
      r && current
        ? {
            ...r,
            nations: {
              ...r.nations,
              [nation]: {
                ...current,
                militaryManpower: Math.max(0, (current.militaryManpower ?? 0) - freed),
              },
            },
          }
        : r,
  };
}
