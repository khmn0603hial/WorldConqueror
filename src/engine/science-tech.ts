import { SCIENCE_TREE } from '../data/science-tree.ts';
import type { ConstructionState } from '../types/construction';
import type { ScienceModifiers } from '../types/research';

export const scienceById = new Map(SCIENCE_TREE.map((node) => [node.id, node]));
const cache = new WeakMap<string[], Readonly<Partial<ScienceModifiers>>>();
const empty: Readonly<Partial<ScienceModifiers>> = Object.freeze({});

export function getScienceModifiers(
  state: ConstructionState,
  id: string,
): Readonly<Partial<ScienceModifiers>> {
  const completed = state.research?.[id]?.completed;
  if (!Array.isArray(completed) || !completed.length) return empty;
  const existing = cache.get(completed);
  if (existing) return existing;
  const modifiers: Partial<ScienceModifiers> = {};
  for (const key of completed) {
    const node = scienceById.get(key);
    if (!node) continue;
    for (const [effect, value] of Object.entries(node.effects) as [keyof ScienceModifiers, number][])
      modifiers[effect] = (modifiers[effect] ?? 0) + value;
  }
  cache.set(completed, modifiers);
  return modifiers;
}
