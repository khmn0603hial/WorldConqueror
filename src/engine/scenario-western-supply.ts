import type { ConstructionContext, ConstructionState, ProvinceProfile } from '../types/construction.ts';
import { seedFactories } from './construction/initial-industry.ts';
import {
  capitals,
  isSupplyHub,
  pathsFrom,
  portLevel,
  seedRailConnections,
  territory,
} from './railway.ts';

const westernEurope = new Set([
  'FRA',
  'GER',
  'GBR',
  'IRE',
  'BEL',
  'HOL',
  'LUX',
  'SWI',
  'AUS',
  'ITA',
  'SPR',
  'POR',
  'DEN',
  'SAR',
]);

export function seedWesternSupply1939(s: ConstructionState, c: ConstructionContext) {
  let next = s;
  const routes: string[][] = [];
  const routers = new Map<string, (id: string) => string[]>();
  const profiles = [...c.profiles.values()];
  for (const region of c.politicalStates ?? []) {
    if (!westernEurope.has(region.ownerId) || !region.coreCountryIds.includes(region.ownerId)) continue;
    const byOwner = new Map<string, ProvinceProfile[]>();
    for (const id of region.provinceIds) {
      const owner = territory(s, c, id);
      const province = c.profiles.get(id);
      if (!owner || !westernEurope.has(owner) || !province) continue;
      const sites = byOwner.get(owner) ?? [];
      sites.push(province);
      byOwner.set(owner, sites);
    }
    for (const [owner, candidates] of byOwner) {
      if (!routers.has(owner)) {
        const own = (id: string) => territory(s, c, id) === owner;
        const seat = s.army?.capitals?.[owner] ?? capitals(c).get(owner);
        const home = pathsFrom(c, seat && own(seat) ? [seat] : [], own);
        const ports = profiles.filter((p) => portLevel(s, p.id) > 0 && own(p.id)).map((p) => p.id);
        const island = pathsFrom(c, ports, own);
        routers.set(owner, (id) => {
          const route = home(id);
          return route.length ? route : island(id);
        });
      }
      const routeTo = routers.get(owner)!;
      const sites = candidates.filter((p) => routeTo(p.id).length);
      const hubs = sites.filter((p) => isSupplyHub(next, p));
      if (hubs.length) {
        for (const hub of hubs) routes.push(routeTo(hub.id));
        continue;
      }
      if (!sites.length) continue;
      sites.sort(
        (a, b) =>
          (b.surrenderPopulation ?? 0) - (a.surrenderPopulation ?? 0) ||
          (next.provinces[b.id]?.infrastructure ?? 1) - (next.provinces[a.id]?.infrastructure ?? 1) ||
          routeTo(a.id).length - routeTo(b.id).length,
      );
      next = seedFactories(next, c, owner, 'SUPPLY_DEPOT', 1, sites, true);
      const hub = sites.find((p) => isSupplyHub(next, p));
      if (hub) routes.push(routeTo(hub.id));
    }
  }
  return routes.length ? seedRailConnections(next, c, routes) : next;
}
