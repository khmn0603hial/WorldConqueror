import type { World } from '../types/world';
export function correctNorthSakhalin(world: World) {
  const north = world.states.find((s) => s.id === 'JPN-state-0237');
  if (!north || north.ownerId !== 'JPN') return world;
  Object.assign(north, {
    name: '북사할린',
    ownerId: 'SOV',
    controllerId: 'SOV',
    coreCountryIds: ['SOV'],
    historicalRegion: '북사할린',
  });
  for (const province of world.provinces)
    if (province.stateId === north.id) {
      province.ownerId = 'SOV';
      province.controllerId = 'SOV';
    }
  for (const city of world.cities) if (city.stateId === north.id) city.ownerId = 'SOV';
  for (const country of world.countries.filter((c) => c.id === 'JPN' || c.id === 'SOV')) {
    const owned = world.states.filter((s) => s.ownerId === country.id);
    country.ownedStateIds = owned.map((s) => s.id);
    country.coreStateIds = world.states
      .filter((s) => s.coreCountryIds.includes(country.id))
      .map((s) => s.id);
    country.geometry = {
      type: 'MultiPolygon',
      coordinates: owned.flatMap((s) =>
        s.geometry.type === 'Polygon' ? [s.geometry.coordinates] : s.geometry.coordinates,
      ),
    };
  }
  return world;
}
