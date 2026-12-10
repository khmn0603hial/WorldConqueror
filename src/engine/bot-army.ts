import type { ConstructionContext, ConstructionState } from '../types/construction';
import type { Formation } from '../types/formation';
import {
  basicFormation,
  canDeployInCore,
  enqueueTraining,
  equipmentNeeds,
  saveFormation,
} from './recruitment.ts';
import { equipmentLedger } from './equipment-ledger.ts';
import { manpowerBalance } from './manpower.ts';
import { formationStats } from './formation-stats.ts';
import { changeDivisionFormation } from './formation-change.ts';
import { capitals } from './railway.ts';
import { techLevel } from './research.ts';
import { resourceGame } from './resource-setup.ts';
import { addProductionLine, factoryOutputs } from './production.ts';

export function advanceBotArmy(s: ConstructionState, c: ConstructionContext, id: string, year: number) {
  if (!s.army || !s.production || !c.resourceGeography) return s;
  const major = ['USA', 'GBR', 'FRA', 'GER', 'ITA', 'JPN', 'SOV'].includes(id);
  const seat = s.army.capitals?.[id] ?? capitals(c).get(id);
  if (!seat || !canDeployInCore(s, c, id, seat)) return s;
  const formations = s.army.formations?.[id] ?? [];
  const stock = equipmentLedger(s.production, id);
  const pickModel = (weapon: 'INFANTRY_EQ' | 'ARMOR') => {
    const latest = techLevel(s, id, weapon);
    return Array.from({ length: latest }, (_, i) => i + 1).reduce(
      (best, level) =>
        stock.available(`${weapon}:${level}`) > stock.available(`${weapon}:${best}`) ? level : best,
      1,
    );
  };
  const level = pickModel('INFANTRY_EQ');
  const battalions = major && year >= 1939 ? 9 : major && year >= 1935 ? 7 : 0;
  const role = (name: string, type: Formation['type'], line: Formation['line']) =>
    formations.find((f) => f.name === name && JSON.stringify(f.line) === JSON.stringify(line)) ?? {
      id: 0,
      name,
      type,
      line,
      support: [],
    };
  const infantry = battalions
    ? role(
        battalions + '보 보병사단',
        'infantry',
        Array.from({ length: battalions }, () => ({ weapon: 'INFANTRY_EQ', level })),
      )
    : (formations.find((f) => f.type === 'infantry') ?? basicFormation());
  const mechanized =
    major &&
    year >= 1939 &&
    role('완전 기계화사단', 'mechanized', [
      ...Array.from({ length: 4 }, () => ({ weapon: 'INFANTRY_EQ' as const, level, motorized: true })),
      ...Array.from({ length: 5 }, () => ({
        weapon: 'ARMOR' as const,
        level: pickModel('ARMOR'),
      })),
    ]);
  let next = s;
  if (mechanized) {
    let available =
      factoryOutputs(resourceGame(s, c), id).length -
      s.production.lines
        .filter((l) => l.nationId === id && l.equipmentType !== 'CONVOY')
        .reduce((sum, l) => sum + l.assignedFactories, 0);
    for (const type of ['ARMOR', 'SUPPORT_EQ'] as const) {
      const production = next.production!;
      if (
        production.lines.some(
          (l) => l.nationId === id && l.equipmentType === type && l.assignedFactories,
        )
      )
        continue;
      const reserve =
        available <= 0
          ? production.lines.find(
              (l) => l.nationId === id && l.equipmentType === 'INFANTRY_EQ' && l.assignedFactories > 1,
            )
          : undefined;
      if (available <= 0 && !reserve) break;
      const added = addProductionLine(
        production,
        id,
        type,
        type === 'SUPPORT_EQ' ? 1 : techLevel(s, id, type),
      );
      if (added === production) continue;
      next = {
        ...next,
        production: {
          ...added,
          lines: added.lines.map((l) =>
            l.id === production.nextId
              ? { ...l, assignedFactories: 1 }
              : l.id === reserve?.id
                ? { ...l, assignedFactories: l.assignedFactories - 1 }
                : l,
          ),
        },
      };
      if (!reserve) available--;
    }
  }
  function registered(f: Formation) {
    if (f.id) return f;
    const found = next.army!.formations?.[id]?.find(
      (x) => x.name === f.name && JSON.stringify(x.line) === JSON.stringify(f.line),
    );
    if (found) return found;
    next = saveFormation(next, id, f);
    return next.army!.formations?.[id]?.at(-1) ?? f;
  }
  const units = next.army!.corps.filter((u) => u.nation === id);
  if (battalions) {
    const form = registered(infantry);
    const unit = units.find(
      (u) =>
        u.type === 'infantry' &&
        (u.formation?.line.length ?? 1) !== battalions &&
        (u.formation?.line.every((b) => b.weapon === 'INFANTRY_EQ') ?? true),
    );
    if (unit && form.id) next = changeDivisionFormation(next, c, id, new Set([unit.id]), form.id).state;
  }
  if (next.army!.training?.some((j) => j.nation === id)) return next;
  const available = manpowerBalance(next, c, id).available;
  const reserve = equipmentLedger(next.production!, id);
  const affordable = (f: Formation) =>
    available >= formationStats(f).men &&
    [...equipmentNeeds(f)].every(([model, count]) => reserve.available(model) >= count);
  const template =
    mechanized &&
    !units.some((u) => u.type === 'mechanized' && u.formation?.name === mechanized.name) &&
    affordable(mechanized)
      ? mechanized
      : infantry;
  return affordable(template) ? enqueueTraining(next, c, id, seat, registered(template)) : next;
}
