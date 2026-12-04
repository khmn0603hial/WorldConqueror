import type { World } from '../types';

const cache = new WeakMap<World, ReturnType<typeof buildIndex>>();
function buildIndex(world: World) {
  const countries = new Map(world.countries.map((c) => [c.id, c]));
  const states = new Map(world.states.map((s) => [s.id, s]));
  const provinces = new Map(world.provinces.map((p) => [p.id, p]));
  const cities = new Map(world.cities.map((c) => [c.id, c]));
  const countryStates = new Map<string, World['states']>();
  const countryCities = new Map<string, World['cities']>();
  for (const country of world.countries) {
    countryStates.set(
      country.id,
      country.ownedStateIds.map((id) => states.get(id)!),
    );
    countryCities.set(country.id, []);
  }
  for (const city of world.cities) countryCities.get(city.ownerId)!.push(city);
  const stats = new Map(
    world.countries.map((c) => {
      const owned = countryStates.get(c.id)!;
      const coreSet = new Set(c.coreStateIds);
      return [
        c.id,
        {
          states: owned.length,
          provinces: owned.reduce((sum, s) => sum + s.provinceIds.length, 0),
          cores: coreSet.size,
          cities: countryCities.get(c.id)!,
          coreCities: world.cities.filter((city) => coreSet.has(city.stateId)),
        },
      ];
    }),
  );
  const priority = ['GER', 'GBR', 'FRA', 'SOV', 'USA', 'JPN', 'CHN', 'ITA'];
  const playable = world.countries
    .filter((c) => c.playable)
    .sort((a, b) => {
      const ai = priority.indexOf(a.id),
        bi = priority.indexOf(b.id);
      return (ai < 0 ? 99 : ai) - (bi < 0 ? 99 : bi) || a.name.localeCompare(b.name, 'ko');
    });
  return { countries, states, provinces, cities, countryStates, countryCities, stats, playable };
}
export function worldIndex(world: World) {
  if (!cache.has(world)) cache.set(world, buildIndex(world));
  return cache.get(world)!;
}
export type WorldIndex = ReturnType<typeof worldIndex>;
