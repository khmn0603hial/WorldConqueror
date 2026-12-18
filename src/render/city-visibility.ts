import type { City } from '../types/world.ts';
export const MINOR_CITY_ZOOM = 12;
export function isCityVisible(city: City, zoom: number) {
  return city.role !== 'minor' || !!city.capital || zoom >= MINOR_CITY_ZOOM;
}

export function showCityName(zoom: number, capital: boolean) {
  return capital || Math.round(zoom * 100) > 714;
}

export function cityNameSize(zoom: number, minor = false) {
  return Math.min(18, Math.max(8, 7 + 2 * Math.log2(zoom) - (minor ? 2 : 0)));
}

export function cityIsCapital(
  city: City,
  capitals?: Record<string, string>,
  territory?: Record<string, string>,
) {
  const seat = capitals?.[city.ownerId];
  return seat ? seat === city.provinceId : !!city.capital && !territory?.[city.provinceId];
}
