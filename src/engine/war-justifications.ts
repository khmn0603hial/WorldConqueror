import type { ConstructionState } from '../types/construction';

export const hasWarJustification = (state: ConstructionState, nation: string, target: string) =>
  state.politics?.[nation]?.warJustifications?.includes(target) === true;

export function warPreparations(state: ConstructionState) {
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
  for (const [nation, politics] of Object.entries(state.politics ?? {})) {
    const pending = politics.bill?.category === 'foreign' ? [politics.bill.targetNation] : [];
    for (const target of new Set([...(politics.warJustifications ?? []), ...pending])) {
      add(nation, target);
      add(target, nation);
      for (const guarantor of guarantors.get(target) ?? []) add(guarantor, nation);
    }
  }
  return borders;
}
