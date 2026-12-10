import { seaDistance } from './sea-regions.ts';
import { unitSupply } from './supply.ts';
import { getWrappedDistance } from '../utils/mapWrap.ts';
import type { ConstructionContext, ConstructionState } from '../types/construction';
import type { Corps } from '../types/army';
import { crossesRiver, defensePartner } from './combat-geography.ts';
import { sameFaction } from './factions.ts';
import { landTravelTicks } from './division-speed.ts';

const crossingCache = new WeakMap<ConstructionContext, Map<string, boolean>>();
export function travelTicks(c: ConstructionContext, u: Corps, from: string, to: string) {
  const a = c.profiles.get(from)!,
    b = c.profiles.get(to)!;
  if (isSeaLeg(c, from, to))
    return Math.max(
      2,
      Math.ceil(
        (a.center && b.center ? seaDistance(a.center, b.center) : distance(a.center, b.center)) / 3,
      ),
    );
  let crossings = crossingCache.get(c);
  if (!crossings) {
    crossings = new Map();
    crossingCache.set(c, crossings);
  }
  const key = [from, to].sort().join('|');
  if (!crossings.has(key)) crossings.set(key, crossesRiver(a.center, b.center, c.rivers));
  const terrain =
    3 +
    (b.mountain && u.type !== 'mountain' ? 4 : 0) +
    (crossings.get(key) && !u.support.includes('engineer') ? 2 : 0);
  return landTravelTicks(u, terrain / 3, a.center, b.center);
}
function relation(s: ConstructionState, c: ConstructionContext, n: string, id: string) {
  const holder = s.army?.control[id] ?? s.army?.annexed?.[id] ?? c.profiles.get(id)?.ownerId;
  const foreign = s.resources?.nations[n];
  if (holder === n) return 'home';
  if (holder && foreign?.atWarWith.includes(holder)) return 'enemy';
  return holder && (foreign?.transitAllies.includes(holder) || sameFaction(s, n, holder))
    ? 'ally'
    : 'neutral';
}
export function fastestRoute(
  s: ConstructionState,
  c: ConstructionContext,
  u: Corps,
  from: string,
  goal: string,
  friendlyOnly = false,
) {
  if (!c.profiles.has(goal) || relation(s, c, u.nation, goal) === 'neutral') return null;
  const costs = new Map([[from, 0]]),
    parent = new Map<string, string>(),
    buckets: string[][] = [[from]];
  for (let t = 0; t < buckets.length; t++)
    for (const here of buckets[t] ?? []) {
      if (costs.get(here) !== t) continue;
      if (here === goal) {
        const route: string[] = [];
        for (let p = goal; p !== from; p = parent.get(p)!) route.push(p);
        return route.reverse();
      }
      for (const id of c.profiles.get(here)!.neighborIds) {
        const side = relation(s, c, u.nation, id);
        if (!c.profiles.has(id) || side === 'neutral' || (friendlyOnly && side === 'enemy')) continue;
        const cost = t + travelTicks(c, u, here, id);
        if (cost >= (costs.get(id) ?? Infinity)) continue;
        costs.set(id, cost);
        parent.set(id, here);
        (buckets[cost] ??= []).push(id);
      }
    }
  return null;
}
export function manualOrder(
  s: ConstructionState,
  c: ConstructionContext,
  n: string,
  ids: Set<number>,
  goal: string,
  append: boolean,
  source: 'manual' | 'plan' | 'fallback' = 'manual',
) {
  if (!s.army) return s;
  let changed = false;
  const corps = s.army.corps.map((u) => {
    if (u.nation !== n || !ids.has(u.id) || u.retreat?.tick === s.tick) return u;
    const existing =
      append && source === 'manual' && u.planOrder
        ? []
        : (u.march?.path ?? (u.target ? [u.target] : []));
    const from = append ? (existing.at(-1) ?? u.location) : u.location;
    const route =
      fastestRoute(s, c, u, from, goal, source === 'fallback') ??
      (source === 'fallback' ? null : seaRoute(s, c, u, from, goal));
    if (!route) return u;
    const path = append ? [...existing, ...route] : route;
    const same = path[0] === existing[0];
    changed = true;
    const target =
      path[0] &&
      !isSeaLeg(c, u.location, path[0]) &&
      relation(s, c, n, path[0]) === 'enemy' &&
      s.army!.corps.some(
        (d) =>
          d.location === path[0] &&
          d.nation !== n &&
          defensePartner(
            s,
            s.army?.control[path[0]] ?? s.army?.annexed?.[path[0]] ?? c.profiles.get(path[0])?.ownerId,
            d.nation,
          ),
      )
        ? path[0]
        : undefined;
    const updated: Corps = {
      ...u,
      target,
      march: path.length ? { path, elapsed: same ? (u.march?.elapsed ?? 0) : 0 } : undefined,
    };
    if (source !== 'manual') updated.planOrder = true;
    else delete updated.planOrder;
    return updated;
  });
  return changed ? { ...s, army: { ...s.army, corps } } : s;
}

// Called on the tick's private army copy. Enemy entry waits for combat resolution.
export function advanceMarches(s: ConstructionState, c: ConstructionContext) {
  const a = s.army!;
  for (const u of a.corps) {
    if (!u.march) continue;
    const id = u.march.path[0];
    if (
      (!c.profiles.get(u.location)?.neighborIds.includes(id) &&
        !usableSeaLeg(s, c, u, u.location, id)) ||
      relation(s, c, u.nation, id) === 'neutral'
    ) {
      delete u.march;
      delete u.target;
      continue;
    }
    const duration = travelTicks(c, u, u.location, id);
    u.march.elapsed = Math.min(duration, u.march.elapsed + (0.35 + (0.65 * unitSupply(s, c, u)) / 100));
    if (relation(s, c, u.nation, id) === 'enemy') {
      if (isSeaLeg(c, u.location, id) && u.march.elapsed < duration) continue;
      const holder = a.control[id] ?? a.annexed?.[id] ?? c.profiles.get(id)?.ownerId;
      if (
        a.corps.some(
          (d) => d.location === id && d.nation !== u.nation && defensePartner(s, holder, d.nation),
        )
      ) {
        u.target = id;
        continue;
      }
      if (u.march.elapsed === duration) a.control[id] = u.nation;
    }
    delete u.target;
    if (u.march.elapsed === duration) arrive(u, id);
  }
}
export function arrive(u: Corps, id: string) {
  u.location = id;
  delete u.target;
  if (u.march) {
    u.march.path.shift();
    u.march.elapsed = 0;
    if (!u.march.path.length) delete u.march;
  }
}

function distance(a?: [number, number], b?: [number, number]) {
  return a && b ? getWrappedDistance(...a, ...b) : 360;
}
export const isSeaLeg = (c: ConstructionContext, from: string, to: string) =>
  !c.profiles.get(from)?.neighborIds.includes(to);
function portOpen(s: ConstructionState, c: ConstructionContext, id: string) {
  return !!c.profiles.get(id)?.isCoastal && (s.provinces[id]?.works.NAVAL_PORT ?? 0) > 0;
}
function usableSeaLeg(s: ConstructionState, c: ConstructionContext, u: Corps, from: string, to: string) {
  return (
    portOpen(s, c, from) &&
    portOpen(s, c, to) &&
    ['home', 'ally'].includes(relation(s, c, u.nation, from)) &&
    relation(s, c, u.nation, to) !== 'neutral'
  );
}
function seaRoute(s: ConstructionState, c: ConstructionContext, u: Corps, from: string, goal: string) {
  const landing = relation(s, c, u.nation, goal) === 'enemy';
  if (landing ? !portOpen(s, c, goal) : !['home', 'ally'].includes(relation(s, c, u.nation, goal)))
    return null;
  const ports = [...c.profiles.values()].filter(
    (p) =>
      p.isCoastal &&
      (s.provinces[p.id]?.works.NAVAL_PORT ?? 0) > 0 &&
      ['home', 'ally'].includes(relation(s, c, u.nation, p.id)),
  );
  const nearest = (id: string) =>
    [...ports].sort(
      (a, b) =>
        distance(c.profiles.get(id)?.center, a.center) - distance(c.profiles.get(id)?.center, b.center),
    );
  const land = (a: string, b: string) => {
    const path = fastestRoute(s, c, u, a, b);
    return path?.every((id) => ['home', 'ally'].includes(relation(s, c, u.nation, id))) ? path : null;
  };
  for (const departure of nearest(from)) {
    const first = land(from, departure.id);
    if (!first) continue;
    const reachable = (id: string) => {
      const end = c.profiles.get(id)?.center;
      return !departure.center || !end || Number.isFinite(seaDistance(departure.center, end));
    };
    if (landing && reachable(goal) && isSeaLeg(c, departure.id, goal)) return [...first, goal];
    if (landing) continue;
    for (const arrival of nearest(goal)) {
      if (arrival === departure || !isSeaLeg(c, departure.id, arrival.id)) continue;
      const end = land(arrival.id, goal);
      if (end && reachable(arrival.id)) return [...first, arrival.id, ...end];
    }
  }
  return null;
}
