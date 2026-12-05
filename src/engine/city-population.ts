import observations from '../data/city-populations.json' with { type: 'json' };
import type { City } from '../types/world.ts';
export interface CityPopulation {
  population: number;
  year: number;
  sourceName: string;
  sourceId: string;
  sourceUrl: string;
  note?: string;
  approximate?: boolean;
}
export const CITY_POPULATIONS = observations as Record<string, CityPopulation>;
export function urbanPopulation(cities: City[], nation: string) {
  const own = cities.filter((city) => city.ownerId === nation);
  const known = own.flatMap((city) => (CITY_POPULATIONS[city.id] ? [CITY_POPULATIONS[city.id]] : []));
  return {
    population: known.reduce((sum, city) => sum + city.population, 0),
    known: known.length,
    total: own.length,
    approximate: known.filter((city) => city.approximate).length,
    earliest: Math.min(...known.map((city) => city.year)),
    latest: Math.max(...known.map((city) => city.year)),
  };
}
export function cityPopulationDescription(cityId: string) {
  const city = CITY_POPULATIONS[cityId];
  return city
    ? `${city.approximate ? '약 ' : ''}${city.population.toLocaleString('ko-KR')}명 · ${city.year}년${city.note ? ' · ' + city.note : ' 도시 통계'}`
    : '당시 도시 인구 미확인';
}
