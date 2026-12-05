import type { City } from '../types/world.ts';
export const MINOR_CITY_ZOOM = 12;
export function isCityVisible(city: City, zoom: number) {
  return city.role !== 'minor' || !!city.capital || zoom >= MINOR_CITY_ZOOM;
}
