import { equipmentOnHand } from './reinforcement.ts';
import { basicFormation, equipmentNeeds } from './recruitment.ts';
import { formationStats } from './formation-stats.ts';
import type { ConstructionState } from '../types/construction';
import type { EquipmentType } from '../types/production';

export function disbandDivisions(s: ConstructionState, nation: string, ids: Set<number>) {
  const army = s.army;
  if (!army) return s;
  const removed = army.corps.filter((u) => u.nation === nation && ids.has(u.id));
  if (!removed.length) return s;
  const corps = army.corps.filter((u) => !removed.includes(u));
  const groups = army.groups?.filter(
    (g) => g.nation !== nation || corps.some((u) => u.group === g.id && u.nation === nation),
  );
  return refund(
    { ...s, army: { ...army, corps, groups } },
    nation,
    removed.map((u) => ({
      f: u.formation ?? { ...basicFormation(), support: u.support },
      strength: Math.min(1, Math.max(0, u.strength / 100)),
      reserved: !!u.manpowerReserved,
      personnel: u.personnel === undefined ? undefined : u.personnel / 100,
      equipment: equipmentOnHand(u),
    })),
  );
}
export function cancelTraining(s: ConstructionState, nation: string, id: number) {
  const jobs = s.army?.training,
    job = jobs?.find((j) => j.id === id && j.nation === nation);
  if (!job || !jobs || !s.army) return s;
  const next = { ...s, army: { ...s.army, training: jobs.filter((j) => j !== job) } };
  return job.equipped ? refund(next, nation, [{ f: job.formation, strength: 1, reserved: true }]) : next;
}
function refund(
  s: ConstructionState,
  nation: string,
  returns: {
    f: import('../types/formation').Formation;
    strength: number;
    reserved: boolean;
    personnel?: number;
    equipment?: import('../types/army').Corps['equipment'];
  }[],
) {
  const production = s.production ?? {
    nextId: 1,
    lines: [],
    equipmentStockpile: {},
    variantStockpile: {},
  };
  const totals = { ...production.equipmentStockpile[nation] },
    models = { ...production.variantStockpile?.[nation] };
  let freed = 0;
  for (const { f, strength, reserved, equipment, personnel } of returns) {
    for (const [model, need] of equipmentNeeds(f)) {
      const count = Math.floor(equipment?.[model] ?? need * strength),
        type = model.split(':')[0] as EquipmentType;
      totals[type] = (totals[type] ?? 0) + count;
      models[model] = (models[model] ?? 0) + count;
    }
    if (reserved) freed += Math.floor(formationStats(f).men * (personnel ?? strength));
  }
  const r = s.resources,
    current = r?.nations[nation];
  return {
    ...s,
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
