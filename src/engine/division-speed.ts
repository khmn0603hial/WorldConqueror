import type { Corps, CorpsType } from '../types/army';
import type { Formation } from '../types/formation';
import { tankSpeedKmh } from './equipment-models.ts';
import { getShortestDeltaX } from '../utils/mapWrap.ts';
import { formationType } from './formation-stats.ts';

export function divisionSpeedKmh(type: CorpsType, line: Formation['line'] = []) {
  const armor = line.filter((b) => b.weapon === 'ARMOR');
  if (armor.length && line.some((b) => b.weapon === 'INFANTRY_EQ')) return 4;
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
  let kilometers = 72;
  if (a && b) {
    const radians = Math.PI / 180;
    const x = Math.sin((getShortestDeltaX(a[0], b[0]) * radians) / 2);
    const y = Math.sin(((b[1] - a[1]) * radians) / 2);
    const haversine = y * y + Math.cos(a[1] * radians) * Math.cos(b[1] * radians) * x * x;
    kilometers = 12742 * Math.asin(Math.sqrt(Math.min(1, haversine)));
  }
  return Math.max(1, Math.ceil((kilometers * terrain) / (speed * 6)));
}
