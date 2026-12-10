import type { ConstructionState } from '../types/construction';

export const hasWarJustification = (state: ConstructionState, nation: string, target: string) =>
  state.politics?.[nation]?.warJustifications?.includes(target) === true;

export function warPreparations(state: ConstructionState) {
  const borders = new Map<string, Set<string>>();
  const add = (nation: string, target: string) => {
    if (
      !state.resources?.nations[target] ||
      state.army?.defeated?.includes(nation) ||
      state.army?.defeated?.includes(target)
    )
      return;
    const opponents = borders.get(nation) ?? new Set<string>();
    opponents.add(target);
    borders.set(nation, opponents);
  };
  for (const [nation, politics] of Object.entries(state.politics ?? {})) {
    const pending = politics.bill?.category === 'foreign' ? [politics.bill.targetNation] : [];
    for (const target of new Set([...(politics.warJustifications ?? []), ...pending])) {
      add(nation, target);
      add(target, nation);
    }
  }
  return borders;
}
