import type { ConstructionState } from '../types/construction';
import type { Formation } from '../types/formation';
import { equipmentLedger, type Model } from './equipment-ledger.ts';
import { formationStats } from './formation-stats.ts';
import { equipmentNeeds } from './recruitment.ts';
import { equipmentOnHand } from './reinforcement.ts';

export function updateDeployedFormation(s: ConstructionState, nation: string, formation: Formation) {
  const army = s.army;
  if (!army?.corps.some((u) => u.nation === nation && u.formation?.id === formation.id)) return s;

  const requirements = equipmentNeeds(formation);
  const requiredEquipment = [...requirements.values()].reduce((sum, count) => sum + count, 0);
  const neededMen = formationStats(formation).men;
  const modelKey = JSON.stringify([formation.type, formation.line, formation.support]);
  let stock: ReturnType<typeof equipmentLedger> | undefined;
  let released = 0;
  const corps = army.corps.map((unit) => {
    const old = unit.formation;
    if (unit.nation !== nation || old?.id !== formation.id) return unit;
    const next = {
      ...unit,
      type: formation.type,
      formation: structuredClone(formation),
      support: [...formation.support],
      modelKey,
    };
    const oldNeeds = equipmentNeeds(old);
    if (
      oldNeeds.size !== requirements.size ||
      [...requirements].some(([key, count]) => oldNeeds.get(key) !== count)
    ) {
      const equipment = equipmentOnHand(unit);
      let kept = 0;
      next.equipment = Object.fromEntries(
        [...requirements].map(([key, count]) => {
          const retained = Math.min(count, equipment[key] ?? 0);
          kept += retained;
          return [key, retained];
        }),
      );
      next.strength = (100 * kept) / requiredEquipment;
      for (const [key, count] of Object.entries(equipment) as [Model, number][]) {
        const excess = Math.floor(count - (next.equipment[key] ?? 0));
        if (excess <= 0) continue;
        stock ??= equipmentLedger(
          s.production ?? { nextId: 1, lines: [], equipmentStockpile: {} },
          nation,
        );
        stock.add(key, excess);
      }
    }
    const previousSize = formationStats(old).men;
    if (previousSize !== neededMen) {
      const present = Math.round((previousSize * (unit.personnel ?? 100)) / 100);
      next.personnel = Math.min(100, (100 * present) / neededMen);
      if (unit.manpowerReserved) released += Math.max(0, present - neededMen);
    }
    return next;
  });

  const country = s.resources?.nations[nation];
  return {
    ...s,
    army: { ...army, corps },
    production: stock?.result() ?? s.production,
    resources:
      s.resources && country && released
        ? {
            ...s.resources,
            nations: {
              ...s.resources.nations,
              [nation]: {
                ...country,
                militaryManpower: Math.max(0, (country.militaryManpower ?? 0) - released),
              },
            },
          }
        : s.resources,
  };
}
