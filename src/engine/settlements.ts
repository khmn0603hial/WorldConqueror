import { joseonDisplayName } from '../data/joseon-city-names.ts';
import { uzhhorodProvinceId } from '../data/czech-partition.ts';
import type { City, World } from '../types/world.ts';
/** Add zoom-only settlements without regenerating the frozen political map. */
export function withMinorCities(world: World, minor: City[]): World {
  const ids = new Set(world.cities.map((c) => c.id));
  const provinces = new Map(world.provinces.map((p) => [p.id, p]));
  const valid = minor.filter(
    (c) =>
      !ids.has(c.id) &&
      provinces.get(c.provinceId)?.ownerId === c.ownerId &&
      provinces.get(c.provinceId)?.stateId === c.stateId &&
      !provinces.get(c.provinceId)?.cityId,
  );
  const joseon = new Set(world.states.filter((state) => state.name === '조선').map((state) => state.id));
  const displayed = valid.map((city) => {
    const name =
      city.id === 'minor-' + uzhhorodProvinceId
        ? '우주호로트'
        : joseon.has(city.stateId)
          ? joseonDisplayName(city.name)
          : undefined;
    return name ? { ...city, name, searchAlias: city.name } : city;
  });
  const byProvince = new Map(displayed.map((c) => [c.provinceId, c]));
  const capitals = new Map(valid.filter((c) => c.capital).map((c) => [c.ownerId, c.provinceId]));
  const cities = [...world.cities, ...displayed];
  const byState = new Map<string, string[]>();
  for (const city of cities) {
    const list = byState.get(city.stateId) ?? [];
    list.push(city.id);
    byState.set(city.stateId, list);
  }
  return {
    ...world,
    cities,
    provinces: world.provinces.map((p) => {
      const city = byProvince.get(p.id);
      const capital = capitals.get(p.ownerId);
      return city || capital
        ? {
            ...p,
            cityId: city?.id ?? p.cityId,
            name: city?.name ?? p.name,
            isCapital: capital ? p.id === capital : p.isCapital,
          }
        : p;
    }),
    states: world.states.map((s) => ({ ...s, cityIds: byState.get(s.id) ?? [] })),
  };
}
