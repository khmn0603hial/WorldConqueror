import { initialEconomy } from './economy.ts';
import { CITY_POPULATIONS } from './city-population.ts';
import { getMaxAllowedSlots } from './construction/rules.ts';
import { nationState } from './construction/state.ts';
import type { Coordinate, World } from '../types/world';
import type { ConstructionContext, ConstructionState } from '../types/construction';
import type {
  ResourceGameState,
  ResourceNation,
  ResourceProvince,
  ResourceState,
} from '../types/resources';
import { emptyResources } from '../data/resources.ts';
import { provinceState } from './construction/state.ts';
import { seedEuropeanDepots } from './construction/initial-supply.ts';
const hash = (id: string) => [...id].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 17);
function insideRing([x, y]: Coordinate, ring: Coordinate[]) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [ax, ay] = ring[i],
      [bx, by] = ring[j];
    if (ay > y !== by > y && x < ax + ((bx - ax) * (y - ay)) / (by - ay)) inside = !inside;
  }
  return inside;
}
export function createResourceGeography(world: World, context: ConstructionContext) {
  const provinces: Record<string, ResourceProvince> = {},
    borders: Record<string, Set<string>> = {};
  const cores = new Map(world.states.map((s) => [s.id, s.coreCountryIds]));
  const ids = new Map(world.provinces.map((p) => [p.id, p]));
  for (const p of world.provinces) {
    const profile = context.profiles.get(p.id)!,
      n = hash(p.id),
      [lng, lat] = p.center;
    const inBox = ([west, south, east, north]: number[]) =>
      lng >= west && lng <= east && lat >= south && lat <= north;
    const oilBelt = [
      [-125, 30, -95, 44],
      [43, 16, 57, 32],
      [47, 38, 52, 43],
      [24, 43, 28, 46],
      [-5, 23, 32, 33],
      [46, 26, 57, 36],
      [-74, 7, -62, 12],
    ].some(inBox);
    const cornBelt = p.ownerId === 'USA' && inBox([-102, 36, -81, 46]);
    const nearRiver = world.terrain.rivers.some(
      (r) =>
        inBox([r.bounds[0] - 0.65, r.bounds[1] - 0.65, r.bounds[2] + 0.65, r.bounds[3] + 0.65]) &&
        (r.geometry.type === 'LineString' ? [r.geometry.coordinates] : r.geometry.coordinates).some(
          (line) =>
            line.some(
              ([x, y]) => Math.hypot((x - lng) * Math.cos((lat * Math.PI) / 180), y - lat) < 0.85,
            ),
        ),
    );
    const mountain = world.terrain.mountains.some((m) => {
      if (!inBox(m.bounds)) return false;
      const polygons = m.geometry.type === 'Polygon' ? [m.geometry.coordinates] : m.geometry.coordinates;
      return polygons.some(
        ([outer, ...holes]) =>
          insideRing(p.center, outer) && !holes.some((ring) => insideRing(p.center, ring)),
      );
    });
    profile.mountain = mountain;
    const colonialFarmland =
      (p.ownerId === 'JPN' || p.ownerId === 'KGG') &&
      (inBox([124, 34, 131, 43]) || inBox([120, 21.8, 122.2, 25.4])) &&
      n % 5 !== 0;
    const farmland =
      colonialFarmland ||
      cornBelt ||
      (p.ownerId !== 'USA' && nearRiver && Math.abs(lat) < 62 && n % 3 === 0);
    provinces[p.id] = {
      id: p.id,
      location: p.center,
      farmland,
      rice:
        !mountain &&
        lat < 45 &&
        (['JPN', 'KGG', 'CHN'].includes(p.ownerId) || (lat > 7 && lat < 28 && lng > 75 && lng < 110)),
      controllerId: p.controllerId,
      stateId: p.stateId,
      cores: cores.get(p.stateId),
      coastal: profile.isCoastal,
      neighborIds: p.neighborIds,
      base: {
        STEEL: mountain && n % 3 === 0 ? 8 + (profile.industryWeight ?? 0) * 4 : 0,
        OIL: oilBelt ? 16 : 0,
        RARE_METALS: n % 11 === 0 ? 8 : 0,
        RATIONS: 0,
      },
    };
    borders[p.controllerId] ??= new Set();
    for (const id of p.neighborIds) {
      const other = ids.get(id)?.controllerId;
      if (other && other !== p.controllerId) borders[p.controllerId].add(other);
    }
  }
  const population: Record<string, number> = {};
  for (const city of world.cities) {
    const nation = provinces[city.provinceId]?.controllerId ?? city.ownerId;
    population[nation] = (population[nation] ?? 0) + (CITY_POPULATIONS[city.id]?.population ?? 0);
  }
  return {
    population,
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
  for (const owner of new Set(Object.values(state.army?.annexed ?? {})))
    nations[owner] ??= newResourceNation();
  const constructionNations = { ...state.nations };
  let nextId = state.nextId;
  const seedFarms = !state.resources?.farmsInitialized;
  const ports = new Map<string, string>();
  for (const profile of context.profiles.values()) {
    nations[profile.ownerId] ??= newResourceNation();
    const base = context.resourceGeography.provinces[profile.id]?.base;
    const province = provinceState(state, context, profile.id);
    if (base && (base.STEEL || base.RARE_METALS || province.deposits.length))
      provinces[profile.id] = {
        ...province,
        deposits: [
          ...new Set([
            ...province.deposits.filter((deposit) => !['STEEL', 'RARE_METALS'].includes(deposit)),
            ...(base.STEEL ? ['STEEL'] : []),
            ...(base.RARE_METALS ? ['RARE_METALS'] : []),
          ]),
        ],
      };
    const current = provinces[profile.id] ?? province;
    if (!state.portSetupVersion && profile.portName && !current.works.NAVAL_PORT)
      provinces[profile.id] = { ...current, works: { ...current.works, NAVAL_PORT: 1 } };
    if (
      seedFarms &&
      context.resourceGeography.provinces[profile.id]?.farmland &&
      current.factorySlots.length < getMaxAllowedSlots(current, profile.urbanTier) &&
      !state.queue.some((job) => job.provinceId === profile.id)
    ) {
      provinces[profile.id] = {
        ...(provinces[profile.id] ?? current),
        factorySlots: [
          ...current.factorySlots,
          { id: 'factory-job-' + nextId++, type: 'FARM', costIC: 90, completedAt: 0 },
        ],
      };
      const nation = constructionNations[profile.ownerId] ?? nationState(state, profile.ownerId);
      constructionNations[profile.ownerId] = {
        ...nation,
        buildingCounts: {
          ...nation.buildingCounts,
          FARM: (nation.buildingCounts.FARM ?? 0) + 1,
        },
      };
    }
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
  return seedEuropeanDepots(
    {
      ...state,
      portSetupVersion: 1,
      provinces,
      nations: constructionNations,
      economy:
        state.economy ?? Object.fromEntries(Object.keys(nations).map((id) => [id, initialEconomy(id)])),
      nextId,
      resources: { ...resources, nations, farmsInitialized: true },
    },
    context,
  );
}
const occupationGeography = new WeakMap<
  ConstructionContext,
  {
    key: string;
    base: NonNullable<ConstructionContext['resourceGeography']>['provinces'];
    provinces: ResourceGameState['provinces'];
  }
>();
export function resourceGame(state: ConstructionState, context: ConstructionContext): ResourceGameState {
  if (!state.resources || !context.resourceGeography) throw new Error('자원 데이터 없음');
  const army = state.army;
  const changed =
    army && (Object.keys(army.control).length || Object.keys(army.annexed ?? {}).length)
      ? { ...army.annexed, ...army.control }
      : undefined;
  const base = context.resourceGeography.provinces;
  let provinces = base;
  if (changed) {
    const key = JSON.stringify(changed);
    const existing = occupationGeography.get(context);
    if (existing?.key === key && existing.base === base)
      return {
        resources: state.resources,
        construction: state,
        ...context.resourceGeography,
        provinces: existing.provinces,
      };
    provinces = { ...base };
    occupationGeography.set(context, { key, base, provinces });
  }
  if (changed)
    for (const [id, owner] of Object.entries(changed))
      if (provinces[id]?.controllerId !== owner && provinces[id])
        (provinces as Record<string, ResourceProvince>)[id] = { ...provinces[id], controllerId: owner };
  return { resources: state.resources, construction: state, ...context.resourceGeography, provinces };
}
