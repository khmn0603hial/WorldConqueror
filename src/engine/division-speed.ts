import type { Corps, CorpsType } from '../types/army';
import type { Formation } from '../types/formation';
import { tankSpeedKmh } from './equipment-models.ts';
import { getGreatCircleDistanceKm } from '../utils/mapWrap.ts';

export function divisionSpeedKmh(type: CorpsType, line: Formation['line'] = []) {
  if (!line.length) {
    if (type === 'armor' || type === 'mechanized') return tankSpeedKmh(1);
    return type === 'motor' ? 10 : 4;
  }
  return Math.min(
    ...line.map((b) => {
      if (b.weapon === 'ARMOR') return tankSpeedKmh(b.level);
      return b.motorized ? 10 : 4;
    }),
  );
}

export function landTravelTicks(u: Corps, terrain: number, a?: [number, number], b?: [number, number]) {
  const speed = divisionSpeedKmh(u.type, u.formation?.line);
  const kilometers = a && b ? getGreatCircleDistanceKm(a, b) : 72;
  return Math.max(1, Math.ceil((kilometers * terrain) / (speed * 6)));
}
