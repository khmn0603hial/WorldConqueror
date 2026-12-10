import { focusAppeal, germanWarFocusBlock, beneluxTargets } from './german-focus-diplomacy.ts';
import type { ConstructionContext, ConstructionState } from '../types/construction';

export const hasWarJustification = (state: ConstructionState, nation: string, target: string) =>
  state.politics?.[nation]?.warJustifications?.includes(target) === true;

export function warPreparations(state: ConstructionState, context?: ConstructionContext) {
  const borders = new Map<string, Set<string>>();
  const add = (nation: string, target: string) => {
    if (
      nation === target ||
      !state.resources?.nations[nation] ||
      !state.resources?.nations[target] ||
      state.army?.defeated?.includes(nation) ||
      state.army?.defeated?.includes(target)
    )
      return;
    const opponents = borders.get(nation) ?? new Set<string>();
    opponents.add(target);
    borders.set(nation, opponents);
  };
  const guarantors = new Map<string, string[]>();
  for (const [guarantor, countries] of Object.entries(state.army?.guarantees ?? {}))
    for (const target of countries) {
      const list = guarantors.get(target) ?? [];
      list.push(guarantor);
      guarantors.set(target, list);
    }
  const warn = (nation: string, target: string) => {
    add(nation, target);
    add(target, nation);
    for (const guarantor of guarantors.get(target) ?? []) add(guarantor, nation);
  };
  const focus = state.germanFocus?.active?.id;
  if (focus && context && !germanWarFocusBlock(state, context, focus)) {
    if (focus === 'benelux-bypass') {
      for (const target of beneluxTargets(state, context)) warn('GER', target);
    } else if (focus === 'barbarossa') {
      warn('GER', 'SOV');
    } else if (['anschluss', 'munich', 'czech', 'memel', 'danzig'].includes(focus)) {
      const target = focusAppeal(state, focus)?.target;
      if (target) warn('GER', target);
    }
  }
  for (const [nation, politics] of Object.entries(state.politics ?? {})) {
    const pending = politics.bill?.category === 'foreign' ? [politics.bill.targetNation] : [];
    for (const target of new Set([...(politics.warJustifications ?? []), ...pending])) {
      warn(nation, target);
    }
  }
  return borders;
}
