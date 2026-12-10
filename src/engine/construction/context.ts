import { createResourceGeography } from '../resource-setup.ts';
import { NORTH_ITALY_REGIONS } from '../../data/nation-industry.ts';
import { INDUSTRIAL_CITIES } from '../../data/initial-industry.ts';
import { CITY_POPULATIONS } from '../city-population.ts';
import { historicalPorts } from '../port-geography.ts';
import type { World } from '../../types.ts';
import type { ConstructionContext, ProvinceProfile } from '../../types/construction.ts';

export interface ConstructionProfiles {
  schemaVersion: 1;
  worldSha256: string;
  previousWorldSha256?: string;
  previousWorldSha256s?: string[];
  provinceAliases?: Record<string, string>;
  coastalProvinceIds: string[];
}
export function createConstructionContext(
  world: World,
  coastal: ConstructionProfiles,
): ConstructionContext {
  const coast = new Set(coastal.coastalProvinceIds);
  const ports = historicalPorts(world, coast);
  const cities = new Map(world.cities.map((city) => [city.id, city]));
  const states = new Map(world.states.map((s) => [s.id, s]));
  const europe = new Set(
    world.countries.filter((country) => country.region === '유럽').map((country) => country.id),
  );
  const profiles = new Map<string, ProvinceProfile>();
  for (const p of world.provinces) {
    const city = p.cityId ? cities.get(p.cityId) : null;
    const state = states.get(p.stateId)!;
    const northernItaly =
      p.ownerId === 'ITA' && NORTH_ITALY_REGIONS.includes(state.historicalRegion ?? '');
    profiles.set(p.id, {
      id: p.id,
      stateId: p.stateId,
      name: p.name,
      latitude: p.center[1],
      center: p.center,
      landAreaEstimate:
        Math.abs((p.bounds[2] - p.bounds[0]) * (p.bounds[3] - p.bounds[1])) *
        Math.cos((p.center[1] * Math.PI) / 180),
      europeanMetropolis:
        !!city?.populationMinimum &&
        europe.has(p.ownerId) &&
        city.coordinate[0] >= -31 &&
        city.coordinate[0] < 60 &&
        city.coordinate[1] >= 34 &&
        state.coreCountryIds.includes(p.ownerId),
      victoryPoints: p.isCapital ? 5 : p.cityId ? 1 : 0,
      surrenderPopulation:
        city && city.role !== 'minor'
          ? Math.max(1, CITY_POPULATIONS[city.id]?.population ?? city.populationMinimum ?? 1)
          : undefined,
      portName: ports.get(p.id),
      ownerId: p.ownerId,
      neighborIds: p.neighborIds,
      isCoastal: coast.has(p.id) && p.ownerId !== 'SWI',
      homeland: state.coreCountryIds.includes(p.ownerId),
      coreCountryIds: state.coreCountryIds,
      initialInfrastructure: northernItaly ? 5 : undefined,
      industryWeight: northernItaly
        ? city
          ? 5
          : 1
        : p.cityId
          ? (INDUSTRIAL_CITIES[p.ownerId]?.[p.cityId] ?? 0)
          : 0,
      urbanTier: !city ? 'RURAL' : city.populationMinimum ? 'METROPOLIS' : 'TOWN',
    });
  }
  const context: ConstructionContext = {
    profiles,
    provinceAliases: coastal.provinceAliases,
    politicalStates: world.states,
    rivers: world.terrain.rivers,
  };
  context.resourceGeography = createResourceGeography(world, context);
  return context;
}
