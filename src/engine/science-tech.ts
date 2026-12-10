import { germanFocusBonuses } from './german-focus-bonuses.ts';
import { SCIENCE_TREE } from '../data/science-tree.ts';
import type { ConstructionState } from '../types/construction';
import type { ScienceModifiers } from '../types/research';

export const scienceById = new Map(SCIENCE_TREE.map((node) => [node.id, node]));
const cache = new WeakMap<string[], Readonly<Partial<ScienceModifiers>>>();
const empty: Readonly<Partial<ScienceModifiers>> = Object.freeze({});

function researchModifiers(state: ConstructionState, id: string): Readonly<Partial<ScienceModifiers>> {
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

export function getScienceModifiers(
  state: ConstructionState,
  id: string,
): Readonly<Partial<ScienceModifiers>> {
  const learned = researchModifiers(state, id);
  const speer =
    id === 'GER' &&
    state.politics?.GER?.rulingBloc === 3 &&
    !!state.politics.GER.appointments?.some(
      (person) => person.id === 6 && !!person.stateId && !person.dead,
    );
  if (id !== 'GER' || (!state.germanFocus?.completed.length && !speer)) return learned;
  const result = { ...learned };
  for (const [key, value] of Object.entries(germanFocusBonuses(state, id)) as [
    keyof ScienceModifiers,
    number,
  ][])
    result[key] = (result[key] ?? 0) + value;
  if (speer) result.constructionSpeedBonus = (result.constructionSpeedBonus ?? 0) + 0.05;
  return result;
}
