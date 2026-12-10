import type { ConstructionState } from '../types/construction';
import type { EquipmentType } from '../types/production';
import type { ResourceGameState } from '../types/resources';
import { techLevel } from './research.ts';
import { addProductionLine, equipment, productionPlan } from './production.ts';
import { chargeFee, lineMaintenancePerDay, productionFee } from './treasury.ts';

export const germanRearmament = (s: ConstructionState, nation: string) =>
  nation === 'GER' && s.germanFocus?.completed.includes('rearmament') === true;

const weapons: Exclude<EquipmentType, 'CONVOY'>[] = [
  'INFANTRY_EQ',
  'ARTILLERY',
  'ARMOR',
  'FIGHTER',
  'SUPPORT_EQ',
  'BOMBER',
];
const resources = ['STEEL', 'OIL', 'RARE_METALS'] as const;
export function prioritizeGermanArms(s: ConstructionState, game: ResourceGameState) {
  const production = s.production;
  if (!production || !germanRearmament(s, 'GER')) return s;
  const plan = productionPlan('GER', game, production);
  const available = plan.factories.length - plan.used;
  if (available <= 0) return s;
  const treasury = s.resources?.nations.GER?.treasury ?? 0;
  const existingCosts = plan.lines.reduce((sum, row) => sum + lineMaintenancePerDay(s, row.line), 0);
  for (const type of weapons) {
    const level = techLevel(s, 'GER', type);
    const line = production.lines.find(
      (l) => l.nationId === 'GER' && l.equipmentType === type && (l.modelLevel ?? 1) === level,
    );
    const supported = Math.min(
      ...equipment[type].needs.map((need, i) =>
        need
          ? Math.floor(Math.max(0, plan.ledger[resources[i]].net - plan.demand[resources[i]]) / need)
          : Infinity,
      ),
    );
    const count = Math.min(available, Math.max(1, supported));
    const base = line ? production : addProductionLine(production, 'GER', type, level);
    const id = line?.id ?? base.nextId - 1;
    const updated = {
      ...base,
      lines: base.lines.map((l) =>
        l.id === id ? { ...l, assignedFactories: l.assignedFactories + count } : l,
      ),
    };
    const upgraded = updated.lines.find((l) => l.id === id);
    if (
      !upgraded ||
      existingCosts + lineMaintenancePerDay(s, { ...upgraded, assignedFactories: count }) > treasury
    )
      continue;
    const changes = productionFee(production, updated, 'GER');
    const opened = chargeFee({ ...s, production: updated }, 'GER', 'line', changes.opened);
    const funded = opened && chargeFee(opened, 'GER', 'assignment', changes.added);
    if (funded) return funded;
  }
  return s;
}
