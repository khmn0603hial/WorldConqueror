import type { ConstructionContext, ConstructionState } from '../types/construction';
import { capitals } from './railway.ts';

export function relocateCapitals(s: ConstructionState, c: ConstructionContext) {
  if (!s.army || !Object.keys(s.army.control).length) return s;
  const seats = { ...s.army.capitals };
  let changed = false;
  const owner = (id: string) => s.army!.annexed?.[id] ?? c.profiles.get(id)?.ownerId;
  const holder = (id: string) => s.army!.control[id] ?? owner(id);
  for (const [nation, original] of capitals(c)) {
    const current = seats[nation] ?? original;
    if (holder(current) === nation) continue;
    const city = [...c.profiles.values()]
      .filter(
        (p) =>
          p.id !== original &&
          p.homeland !== false &&
          owner(p.id) === nation &&
          holder(p.id) === nation &&
          (p.urbanTier === 'METROPOLIS' || p.surrenderPopulation),
      )
      .sort(
        (a, b) =>
          Number(b.urbanTier === 'METROPOLIS') - Number(a.urbanTier === 'METROPOLIS') ||
          (b.surrenderPopulation ?? 0) - (a.surrenderPopulation ?? 0),
      )[0];
    if (city && city.id !== current) {
      seats[nation] = city.id;
      changed = true;
    }
  }
  return changed ? { ...s, army: { ...s.army, capitals: seats } } : s;
}
