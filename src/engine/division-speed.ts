import type { Corps, CorpsType } from '../types/army';
import type { Formation } from '../types/formation';
import { tankSpeedKmh } from './equipment-models.ts';
import { getGreatCircleDistanceKm } from '../utils/mapWrap.ts';
import { formationType } from './formation-stats.ts';

export function divisionSpeedKmh(type: CorpsType, line: Formation['line'] = []) {
  const armor = line.filter((b) => b.weapon === 'ARMOR');
  if (armor.length && line.some((b) => b.weapon === 'INFANTRY_EQ' || b.weapon === 'ARTILLERY'))
    return Math.min(4, ...armor.map((b) => tankSpeedKmh(b.level)));
  const role = line.length ? formationType(type, line) : type;
  if (role === 'armor' || role === 'mechanized') {
    const oldest = armor.length ? Math.min(...armor.map((b) => b.level)) : 1;
    const pace = tankSpeedKmh(oldest);
    return role === 'mechanized' ? Math.min(11, pace) : pace;
  }
  return type === 'motor' ? 8 : 4;
}

export function landTravelTicks(u: Corps, terrain: number, a?: [number, number], b?: [number, number]) {
  const speed = divisionSpeedKmh(u.type, u.formation?.line);
  const kilometers = a && b ? getGreatCircleDistanceKm(a, b) : 72;
  return Math.max(1, Math.ceil((kilometers * terrain) / (speed * 6)));
}
