import { addedGermanFocusIds } from '../data/german-focus-additions.ts';
import { germanFocuses } from '../data/german-focuses.ts';
import type { ConstructionContext, ConstructionState } from '../types/construction';
import { applyGermanFocus } from './german-focus-effects.ts';
import { restoreFocusCores } from './focus-territory.ts';
import { germanGenerals } from './german-generals.ts';

export function applyScenarioFocusAdditions(
  state: ConstructionState,
  c: ConstructionContext,
  year: number,
) {
  if (!state.resources?.nations.GER || state.army?.defeated?.includes('GER')) return state;
  let next = restoreFocusCores(state, c);
  if (next.army) next = { ...next, army: germanGenerals(next.army, next.germanFocus?.completed) };
  for (const node of germanFocuses) {
    const focus = next.germanFocus;
    if (
      !focus ||
      node.year > year ||
      !addedGermanFocusIds.has(node.id) ||
      (node.branch !== undefined && node.branch !== focus.branch) ||
      focus.completed.includes(node.id)
    )
      continue;
    next = applyGermanFocus(
      {
        ...next,
        germanFocus: { ...focus, completed: [...focus.completed, node.id] },
      },
      c,
      node,
    );
  }
  return next;
}
