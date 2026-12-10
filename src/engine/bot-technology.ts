import { SCIENCE_TREE } from '../data/science-tree.ts';
import type { ConstructionContext, ConstructionState } from '../types/construction';
import {
  assignResearch,
  gameYear,
  nationResearch,
  researchLock,
  techLevel,
  weaponProjects,
} from './research.ts';
import { addProductionLine, factoryOutputs } from './production.ts';
import { resourceGame } from './resource-setup.ts';
import { equipmentLedger } from './equipment-ledger.ts';
import { changeDivisionFormation } from './formation-change.ts';
import { advanceBotArmy } from './bot-army.ts';
import { equipmentNeeds } from './recruitment.ts';
import { germanRearmament, prioritizeGermanArms } from './german-rearmament.ts';

export function warSupport(state: ConstructionState, id: string) {
  const nation = state.resources?.nations[id];
  return Math.min(
    100,
    25 +
      (nation?.atWarWith.length ? 45 : 0) +
      (state.economy?.[id]?.law === 'WAR_ECONOMY' ? 20 : 0) +
      (germanRearmament(state, id) ? 15 : 0) +
      (id === 'GER' && state.germanFocus?.completed.includes('general-staff') ? 10 : 0),
  );
}

export function advanceBotTechnology(
  state: ConstructionState,
  context: ConstructionContext,
  player: string | null,
  resources = (s: ConstructionState) => resourceGame(s, context),
) {
  if (!state.resources) return state;
  let next = state;
  const year = gameYear(state.tick);
  const priorities = new Map<
    boolean,
    ((typeof weaponProjects)[number] | (typeof SCIENCE_TREE)[number])[]
  >();
  const candidatesFor = (prefersMilitary: boolean) => {
    const cached = priorities.get(prefersMilitary);
    if (cached) return cached;
    const sorted = [...SCIENCE_TREE, ...weaponProjects].sort((a, b) => {
      const score = (p: typeof a) =>
        Math.max(0, p.targetYear - year) * 3 +
        (('category' in p || p.id.includes('MOTOR_')) === prefersMilitary ? 0 : 2);
      return score(a) - score(b);
    });
    priorities.set(prefersMilitary, sorted);
    return sorted;
  };
  for (const [index, id] of Object.keys(state.resources.nations).entries()) {
    if (state.tick % 28 !== index % 28) continue;
    if (id === player || next.army?.defeated?.includes(id)) continue;
    const prefersMilitary = warSupport(next, id) >= 50;
    const candidates = candidatesFor(prefersMilitary);
    for (const project of candidates) {
      const research = nationResearch(next, id);
      if (research.slots.every(Boolean)) break;
      if (!researchLock(research, project)) next = assignResearch(next, id, project.id);
    }
    if (!next.production || !context.resourceGeography) continue;
    let production = next.production;
    for (const line of production.lines.filter(
      (l) => l.nationId === id && l.equipmentType !== 'CONVOY',
    )) {
      const level = techLevel(
        next,
        id,
        line.equipmentType as Exclude<typeof line.equipmentType, 'CONVOY'>,
      );
      if ((line.modelLevel ?? 1) >= level || !line.assignedFactories) continue;
      if (
        line.equipmentType === 'SUPPORT_EQ' &&
        (line.modelLevel ?? 1) === 1 &&
        line.assignedFactories === 1
      )
        continue;
      if (
        !production.lines.some(
          (l) => l.nationId === id && l.equipmentType === line.equipmentType && l.modelLevel === level,
        )
      )
        production = addProductionLine(production, id, line.equipmentType, level);
      const latest = production.lines.find(
        (l) => l.nationId === id && l.equipmentType === line.equipmentType && l.modelLevel === level,
      );
      if (!latest) continue;
      const reserve = line.assignedFactories >= 4 ? 1 : 0;
      // Keep any existing one-factory legacy reserve from being reassigned on every pass.
      if (line.assignedFactories === 1 && latest.assignedFactories) continue;
      production = {
        ...production,
        lines: production.lines.map((l) =>
          l.id === line.id
            ? { ...l, assignedFactories: reserve }
            : l.id === latest.id
              ? { ...l, assignedFactories: l.assignedFactories + line.assignedFactories - reserve }
              : l,
        ),
      };
    }
    if (!production.lines.some((line) => line.nationId === id && line.equipmentType === 'INFANTRY_EQ')) {
      const capacity = Math.max(
        0,
        factoryOutputs(resources(next), id).length -
          production.lines
            .filter((l) => l.nationId === id && l.equipmentType !== 'CONVOY')
            .reduce((sum, l) => sum + l.assignedFactories, 0),
      );
      if (capacity) {
        production = addProductionLine(
          production,
          id,
          'INFANTRY_EQ',
          techLevel(next, id, 'INFANTRY_EQ'),
        );
        production = {
          ...production,
          lines: production.lines.map((l) =>
            l.id === production.nextId - 1 && l.nationId === id
              ? { ...l, assignedFactories: capacity }
              : l,
          ),
        };
      }
    }
    next = { ...next, production };
    if (germanRearmament(next, id)) next = prioritizeGermanArms(next, resources(next));
    next = advanceBotArmy(next, context, id, year);
    for (const unit of next.army?.corps.filter((u) => u.nation === id && u.formation) ?? []) {
      const form = unit.formation!;
      const stock = equipmentLedger(next.production!, id);
      const line = form.line.map((b) => {
        const level = techLevel(next, id, b.weapon);
        return level > b.level &&
          stock.available(`${b.weapon}:${level}`) > stock.available(`${b.weapon}:${b.level}`)
          ? { ...b, level }
          : b;
      });
      if (line.every((b, i) => b === form.line[i])) continue;
      const changed = { ...form, line };
      if ([...equipmentNeeds(changed)].some(([model, needed]) => stock.available(model) < needed))
        continue;
      const army = next.army!;
      const roster = army.formations?.[id] ?? [];
      const existing = roster.find(
        (f) =>
          JSON.stringify([f.type, f.line, f.support]) ===
          JSON.stringify([changed.type, line, changed.support]),
      );
      const template = existing ?? { ...changed, id: army.next };
      const candidate = existing
        ? next
        : {
            ...next,
            army: {
              ...army,
              next: army.next + 1,
              formations: { ...army.formations, [id]: [...roster, template] },
            },
          };
      const result = changeDivisionFormation(candidate, context, id, new Set([unit.id]), template.id);
      if (result.state !== candidate) next = result.state;
    }
  }
  return next;
}
