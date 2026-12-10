import type { Army } from '../types/army.ts';
import type { ConstructionContext, ConstructionState } from '../types/construction.ts';
import { newResourceNation } from './resource-setup.ts';
import { peaceProvinceIds } from './peace-regions.ts';

export function puppetTerritories(
  s: ConstructionState,
  c: ConstructionContext,
  army: Army,
  loser: string,
) {
  const accord = s.army?.peace?.find((item) => item.loser === loser);
  const conference = accord?.conference;
  if (!conference || !s.resources) return s.resources;
  const members = [loser, ...(accord.subjects ?? [])];
  const allocations = new Map<string, Map<string, string[]>>();
  for (const region of c.politicalStates ?? []) {
    if (!conference.puppetClaims?.[region.id]) continue;
    const sponsor = conference.claims[region.id];
    if (!sponsor) continue;
    const countries = allocations.get(sponsor) ?? new Map<string, string[]>();
    allocations.set(sponsor, countries);
    for (const id of peaceProvinceIds(s, region, members)) {
      const origin = s.army?.annexed?.[id] ?? c.profiles.get(id)?.ownerId ?? loser;
      const sites = countries.get(origin) ?? [];
      sites.push(id);
      countries.set(origin, sites);
    }
  }
  if (!allocations.size) return s.resources;
  const nations = { ...s.resources.nations };
  const split = new Set<string>();
  let serial = 1;
  for (const [sponsor, countries] of allocations) {
    for (const [origin, sites] of countries) {
      split.add(origin);
      let id: string;
      do id = String(serial++).padStart(3, '0');
      while (nations[id] || army.puppetCountries?.[id]);
      const seat = sites.reduce((best, candidate) =>
        (c.profiles.get(candidate)?.victoryPoints ?? 0) > (c.profiles.get(best)?.victoryPoints ?? 0)
          ? candidate
          : best,
      );
      (army.puppetCountries ??= {})[id] = { origin, sponsor, seat };
      (army.subjects ??= {})[id] = sponsor;
      (army.capitals ??= {})[id] = seat;
      for (const site of sites) {
        army.control[site] = id;
        (army.annexed ??= {})[site] = id;
        (army.focusCores ??= {})[site] = id;
      }
      nations[id] = newResourceNation();
    }
  }
  const survivors = new Set<string>();
  for (const province of c.profiles.values()) {
    const owner = army.annexed?.[province.id] ?? province.ownerId;
    if (split.has(owner)) survivors.add(owner);
  }
  army.defeated = army.defeated?.filter((id) => !survivors.has(id));
  army.capitulated = army.capitulated?.filter((id) => !survivors.has(id));
  return { ...s.resources, nations };
}
