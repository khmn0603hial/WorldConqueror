import type { ConstructionState } from '../types/construction';
import type { State } from '../types/world';

export function peaceProvinceIds(s: ConstructionState, region: State, losers: readonly string[]) {
  const annexed = s.army?.annexed;
  return region.provinceIds.filter((id) => losers.includes(annexed?.[id] ?? region.ownerId));
}
