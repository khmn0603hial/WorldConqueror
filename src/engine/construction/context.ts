import { INDUSTRIAL_CITIES } from '../../data/initial-industry.ts';
import type { World } from '../../types.ts';
import type { ConstructionContext, ProvinceProfile } from '../../types/construction.ts';

export interface ConstructionProfiles {
  schemaVersion: 1;
  worldSha256: string;
  previousWorldSha256?: string;
  coastalProvinceIds: string[];
}
export function createConstructionContext(
  world: World,
  coastal: ConstructionProfiles,
): ConstructionContext {
  const coast = new Set(coastal.coastalProvinceIds);
  const cities = new Map(world.cities.map((city) => [city.id, city]));
  const profiles = new Map<string, ProvinceProfile>();
  for (const p of world.provinces) {
    const city = p.cityId ? cities.get(p.cityId) : null;
    profiles.set(p.id, {
      id: p.id,
      name: p.name,
      ownerId: p.ownerId,
      neighborIds: p.neighborIds,
      isCoastal: coast.has(p.id),
      industryWeight: p.cityId ? (INDUSTRIAL_CITIES[p.ownerId]?.[p.cityId] ?? 0) : 0,
      urbanTier: !city ? 'RURAL' : city.populationMinimum ? 'METROPOLIS' : 'TOWN',
    });
  }
  return { profiles };
}
