import { seaDistance } from './sea-regions.ts';
import { getGreatCircleDistanceKm, getWrappedDistance } from '../utils/mapWrap.ts';
import { crossesRiver } from './combat-geography.ts';
import { sameFaction } from './factions.ts';
import { divisionSpeedKmh } from './division-speed.ts';
import type { ConstructionContext, ConstructionState } from '../types/construction';
import type { Corps } from '../types/army';

const crossingCache = new WeakMap<ConstructionContext, Map<string, boolean>>();
const landCosts = new WeakMap<ConstructionContext, Map<string, number>>();
export const movementProfile = (u: Corps) =>
  [
    divisionSpeedKmh(u.type, u.formation?.line),
    u.type === 'mountain',
    u.support.includes('engineer'),
  ] as const;
export function travelTicks(c: ConstructionContext, u: Corps, from: string, to: string) {
  return movementCost(c, movementProfile(u), from, to);
}
export function movementCost(
  c: ConstructionContext,
  profile: ReturnType<typeof movementProfile>,
  from: string,
  to: string,
) {
  const a = c.profiles.get(from)!,
    b = c.profiles.get(to)!;
  if (isSeaLeg(c, from, to))
    return Math.max(
      2,
      Math.ceil(
        (a.center && b.center ? seaDistance(a.center, b.center) : distance(a.center, b.center)) / 3,
      ),
    );
  let edges = landCosts.get(c);
  if (!edges) landCosts.set(c, (edges = new Map()));
  const keyByProfile = `${from}>${to}:${profile.join(':')}`;
  const known = edges.get(keyByProfile);
  if (known !== undefined) return known;
  let crossings = crossingCache.get(c);
  if (!crossings) {
    crossings = new Map();
    crossingCache.set(c, crossings);
  }
  const key = [from, to].sort().join('|');
  if (!crossings.has(key)) crossings.set(key, crossesRiver(a.center, b.center, c.rivers));
  const [speed, mountain, engineer] = profile;
  const terrain = 3 + (b.mountain && !mountain ? 4 : 0) + (crossings.get(key) && !engineer ? 2 : 0);
  const km = a.center && b.center ? getGreatCircleDistanceKm(a.center, b.center) : 72;
  const cost = Math.max(1, Math.ceil((km * (terrain / 3)) / (speed * 6)));
  if (edges.size >= 200000) edges.delete(edges.keys().next().value!);
  edges.set(keyByProfile, cost);
  return cost;
}
export function relation(s: ConstructionState, c: ConstructionContext, n: string, id: string) {
  const holder = s.army?.control[id] ?? s.army?.annexed?.[id] ?? c.profiles.get(id)?.ownerId;
  const foreign = s.resources?.nations[n];
  if (holder === n) return 'home';
  if (holder && foreign?.atWarWith.includes(holder)) return 'enemy';
  return holder && (foreign?.transitAllies.includes(holder) || sameFaction(s, n, holder))
    ? 'ally'
    : 'neutral';
}
export function distance(a?: [number, number], b?: [number, number]) {
  return a && b ? getWrappedDistance(...a, ...b) : 360;
}
export const isSeaLeg = (c: ConstructionContext, from: string, to: string) =>
  !c.profiles.get(from)?.neighborIds.includes(to);
export function portOpen(s: ConstructionState, c: ConstructionContext, id: string) {
  return !!c.profiles.get(id)?.isCoastal && (s.provinces[id]?.works.NAVAL_PORT ?? 0) > 0;
}
export function usableSeaLeg(
  s: ConstructionState,
  c: ConstructionContext,
  u: Corps,
  from: string,
  to: string,
) {
  return (
    portOpen(s, c, from) &&
    portOpen(s, c, to) &&
    ['home', 'ally'].includes(relation(s, c, u.nation, from)) &&
    relation(s, c, u.nation, to) !== 'neutral'
  );
}
