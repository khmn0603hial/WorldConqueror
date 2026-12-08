import type { ConstructionContext, ConstructionState } from '../types/construction';

export function manpowerBalance(s: ConstructionState, c: ConstructionContext, nation: string) {
  const population = c.resourceGeography?.population?.[nation] ?? 0;
  const inService = s.resources?.nations[nation]?.militaryManpower ?? 0;
  const rate = s.politics?.[nation]?.parliament?.conscription ? 0.03 : 0.015;
  const legacy = population
    ? 0
    : 400 * (s.army?.corps.filter((u) => u.nation === nation && !u.formation).length ?? 0);
  const available = Math.max(0, Math.floor(population * rate) + legacy - inService);
  return { civilian: Math.max(0, population - inService - available), inService, available };
}
