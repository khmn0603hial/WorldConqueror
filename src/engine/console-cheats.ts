import { newResourceNation } from './resource-setup.ts';
import type { ConstructionState } from '../types/construction';
import { SCIENCE_TREE } from '../data/science-tree.ts';
import { equipmentLedger } from './equipment-ledger.ts';
import { emptyProduction } from './production.ts';
import { nationResearch, techLevel, weaponProjects } from './research.ts';

export function grantLatestEquipment(state: ConstructionState, id: string) {
  const grants = {
    INFANTRY_EQ: 100000,
    ARTILLERY: 30000,
    ARMOR: 5000,
    FIGHTER: 500,
    BOMBER: 100,
  } as const;
  const stock = equipmentLedger(state.production ?? emptyProduction(), id);
  for (const weapon of Object.keys(grants) as (keyof typeof grants)[]) {
    const level = techLevel(state, id, weapon);
    stock.add(`${weapon}:${level}`, grants[weapon]);
  }
  return { ...state, production: stock.result() };
}

export function unlockAllResearch(state: ConstructionState, id: string) {
  const previous = nationResearch(state, id);
  const unlockedTechLevel = { ...previous.unlockedTechLevel };
  for (const project of weaponProjects)
    unlockedTechLevel[project.category] = Math.max(
      unlockedTechLevel[project.category] ?? 0,
      project.level,
    );
  return {
    ...state,
    research: {
      ...state.research,
      [id]: {
        ...previous,
        unlockedTechLevel,
        completed: [...new Set([...previous.completed, ...SCIENCE_TREE.map((node) => node.id)])],
        slots: previous.slots.map(() => null),
      },
    },
  };
}

export function ensureConsoleNation(s: ConstructionState, id: string, revive = false) {
  const army = s.army;
  if (!s.resources || (s.resources.nations[id] && (!revive || !army?.defeated?.includes(id)))) return s;
  return {
    ...s,
    resources: {
      ...s.resources,
      nations: { ...s.resources.nations, [id]: s.resources.nations[id] ?? newResourceNation() },
    },
    army: revive && army ? { ...army, defeated: army.defeated?.filter((tag) => tag !== id) } : army,
  };
}
