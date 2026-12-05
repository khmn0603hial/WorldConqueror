import type { World } from '../types/world';
import type { ConstructionContext, ConstructionState } from '../types/construction';
import type {
  ResourceGameState,
  ResourceNation,
  ResourceProvince,
  ResourceState,
} from '../types/resources';
import { emptyResources } from '../data/resources.ts';
import { provinceState } from './construction/state.ts';
const hash = (id: string) => [...id].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 17);
export function createResourceGeography(world: World, context: ConstructionContext) {
  const provinces: Record<string, ResourceProvince> = {},
    borders: Record<string, Set<string>> = {};
  const ids = new Map(world.provinces.map((p) => [p.id, p]));
  for (const p of world.provinces) {
    const profile = context.profiles.get(p.id)!,
      n = hash(p.id),
      [lng, lat] = p.center;
    const oilBelt =
      (lng < -85 && lng > -125 && lat > 20 && lat < 42) ||
      (lng > 35 && lng < 65 && lat > 20 && lat < 52) ||
      (lng > 90 && lng < 120 && lat < 8);
    provinces[p.id] = {
      id: p.id,
      controllerId: p.controllerId,
      coastal: profile.isCoastal,
      neighborIds: p.neighborIds,
      base: {
        STEEL: n % 5 === 0 ? 8 + (profile.industryWeight ?? 0) * 4 : 0,
        OIL: oilBelt && n % 3 === 0 ? 16 : n % 43 === 0 ? 4 : 0,
        RARE_METALS: n % 11 === 0 ? 8 : 0,
        RATIONS: Math.abs(lat) < 65 ? (p.cityId ? 2 : 4) : 0.5,
      },
    };
    borders[p.controllerId] ??= new Set();
    for (const id of p.neighborIds) {
      const other = ids.get(id)?.controllerId;
      if (other && other !== p.controllerId) borders[p.controllerId].add(other);
    }
  }
  return {
    provinces,
    landBorders: Object.fromEntries(Object.entries(borders).map(([id, list]) => [id, [...list]])),
  };
}
export function newResourceNation(): ResourceNation {
  return {
    law: 'LIMITED_EXPORTS',
    treasury: 1000,
    stockpile: { OIL: 100, RATIONS: 200 },
    consumption: emptyResources(),
    convoys: 20,
    seaEfficiency: 1,
    transitAllies: [],
    atWarWith: [],
  };
}
export function initializeResources(
  state: ConstructionState,
  context: ConstructionContext,
  seedPorts = true,
): ConstructionState {
  if (!context.resourceGeography) return state;
  const nations = { ...state.resources?.nations },
    provinces = { ...state.provinces };
  const ports = new Map<string, string>();
  for (const profile of context.profiles.values()) {
    nations[profile.ownerId] ??= newResourceNation();
    const base = context.resourceGeography.provinces[profile.id]?.base;
    const province = provinceState(state, context, profile.id);
    if (base && (base.STEEL || base.RARE_METALS))
      provinces[profile.id] = {
        ...province,
        deposits: [
          ...new Set([
            ...province.deposits,
            ...(base.STEEL ? ['STEEL'] : []),
            ...(base.RARE_METALS ? ['RARE_METALS'] : []),
          ]),
        ],
      };
    if (
      profile.isCoastal &&
      (!ports.has(profile.ownerId) ||
        (profile.industryWeight ?? 0) >
          (context.profiles.get(ports.get(profile.ownerId)!)?.industryWeight ?? 0))
    )
      ports.set(profile.ownerId, profile.id);
  }
  if (!state.resources && seedPorts)
    for (const [nation, id] of ports) {
      const existing = Object.values(provinces).some(
        (p) => context.profiles.get(p.id)?.ownerId === nation && p.works.NAVAL_PORT > 0,
      );
      if (!existing) {
        const p = provinces[id] ?? provinceState(state, context, id);
        provinces[id] = { ...p, works: { ...p.works, NAVAL_PORT: 1 } };
      }
    }
  const resources: ResourceState = state.resources ?? { version: 1, nextId: 1, nations, deals: [] };
  return { ...state, provinces, resources: { ...resources, nations } };
}
export function resourceGame(state: ConstructionState, context: ConstructionContext): ResourceGameState {
  if (!state.resources || !context.resourceGeography) throw new Error('자원 데이터 없음');
  return { resources: state.resources, construction: state, ...context.resourceGeography };
}
