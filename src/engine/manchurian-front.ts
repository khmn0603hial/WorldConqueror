import { seedArmies } from './war-setup.ts';
import { enterWar, joinWars } from './subject-wars.ts';
import type { World, Geometry, Coordinate, Province } from '../types/world';
import type { ConstructionContext, ConstructionState } from '../types/construction';
import { recruit, order } from './army.ts';
export interface FrontPatch {
  source: string;
  neighbors: string[];
  center: Coordinate;
  bounds: Province['bounds'];
  geometry: Geometry;
  province: Geometry;
  state: Geometry;
  country: Geometry;
}
const side = 'KIA',
  provinceId = 'KIA-front-1',
  stateId = 'KIA-front';
export function addManchurianFront(world: World, patch: FrontPatch) {
  const source = world.provinces.find((p) => p.id === patch.source)!;
  const state = world.states.find((s) => s.id === source.stateId)!;
  const china = world.countries.find((c) => c.id === source.ownerId)!;
  source.geometry = patch.province;
  state.geometry = patch.state;
  china.geometry = patch.country;
  const area = {
    name: '남만주 독립군 근거지',
    ownerId: side,
    controllerId: side,
    center: patch.center,
    bounds: patch.bounds,
    geometry: patch.geometry,
    isCapital: true,
  };
  world.provinces.push({ ...area, id: provinceId, stateId, cityId: null, neighborIds: patch.neighbors });
  for (const p of world.provinces) if (patch.neighbors.includes(p.id)) p.neighborIds.push(provinceId);
  world.states.push({
    ...area,
    id: stateId,
    coreCountryIds: [side],
    provinceIds: [provinceId],
    cityIds: [],
    isFrontier: true,
    boundaryBasis: 'generated-strategic',
    provinceDensity: { count: 1, ruleId: 'independence-front', label: '독립군 근거지' },
    historicalRegion: '남만주',
  });
  world.countries.push({
    id: side,
    name: '조선독립군',
    fullName: '조선독립군',
    color: '#718758',
    region: china.region,
    category: 'general',
    playable: true,
    ownedStateIds: [stateId],
    coreStateIds: [stateId],
    capital: patch.center,
    capitalName: '남만주 근거지',
    geometry: patch.geometry,
  });
  return world;
}
export function startFront(s: ConstructionState, c: ConstructionContext, player: string | null = null) {
  const home = c.profiles.get(provinceId),
    r = s.resources;
  if (!home || !r?.nations.KIA || !r.nations.JPN) return s;
  const constituent = r.nations.KGG ? 'KGG' : 'JPN';
  const next = joinWars(enterWar(seedArmies(s, c), side, constituent), player);
  const lead = next.army!.corps.find((u) => u.nation === 'JPN' && home.neighborIds.includes(u.location));
  return lead && next.resources!.nations.JPN.atWarWith.includes(side)
    ? order(next, c, 'JPN', lead.id, home.id)
    : next;
}
export function frontOrders(s: ConstructionState, c: ConstructionContext, player: string | null) {
  if (s.tick % 4 !== 0 || !s.army || !s.resources) return s;
  let next = s;
  for (const [nation, relations] of Object.entries(s.resources.nations)) {
    if (player === nation || !relations.atWarWith.length) continue;
    const enemies = next.resources?.nations[nation]?.atWarWith ?? [];
    const unit = next.army!.corps.find(
      (u) =>
        u.nation === nation &&
        !next.army!.groups?.some((g) => g.id === u.group && (g.plan || g.fallback?.length)) &&
        !u.target &&
        !u.march &&
        u.org >= 35 &&
        c.profiles
          .get(u.location)
          ?.neighborIds.some((id) =>
            enemies.includes(next.army!.control[id] ?? c.profiles.get(id)?.ownerId ?? ''),
          ),
    );
    if (unit) {
      const target = c.profiles
        .get(unit.location)!
        .neighborIds.find((id) =>
          enemies.includes(next.army!.control[id] ?? c.profiles.get(id)?.ownerId ?? ''),
        )!;
      next = order(next, c, nation, unit.id, target);
    }
  }
  return next;
}
