import { liberatedController } from './liberation.ts';
import { seaDistance } from './sea-regions.ts';
import { unitSupply } from './supply.ts';
import type { ConstructionContext, ConstructionState } from '../types/construction';
import type { Corps } from '../types/army';
import { defensePartner } from './combat-geography.ts';
import { sharedMovementPath } from './movement-cache.ts';
import {
  distance,
  isSeaLeg,
  movementCost,
  movementProfile,
  portOpen,
  relation,
  travelTicks,
  usableSeaLeg,
} from './movement-geography.ts';

export { isSeaLeg, travelTicks } from './movement-geography.ts';

export function fastestRoute(
  s: ConstructionState,
  c: ConstructionContext,
  u: Corps,
  from: string,
  goal: string,
  friendlyOnly = false,
) {
  if (!c.profiles.has(goal) || relation(s, c, u.nation, goal) === 'neutral') return null;
  const profile = movementProfile(u);
  const access = new Map<string, boolean>();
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
        if (!access.has(id)) {
          const side = relation(s, c, u.nation, id);
          access.set(
            id,
            c.profiles.has(id) && side !== 'neutral' && !(friendlyOnly && side === 'enemy'),
          );
        }
        if (!access.get(id)) continue;
        const cost = t + movementCost(c, profile, here, id);
        if (cost >= (costs.get(id) ?? Infinity)) continue;
        costs.set(id, cost);
        parent.set(id, here);
        (buckets[cost] ??= []).push(id);
      }
    }
  return null;
}
function movementPath(
  s: ConstructionState,
  c: ConstructionContext,
  u: Corps,
  from: string,
  goal: string,
  friendlyOnly: boolean,
) {
  if (friendlyOnly && relation(s, c, u.nation, goal) === 'enemy') return null;
  const profile = movementProfile(u).join(':');
  return sharedMovementPath(
    s,
    c,
    u,
    profile,
    from,
    goal,
    friendlyOnly,
    (a, b) => canTraverse(s, c, u, a, b, friendlyOnly),
    () => fastestRoute(s, c, u, from, goal, friendlyOnly) ?? seaRoute(s, c, u, from, goal),
  );
}

type MoveSource = 'manual' | 'plan' | 'fallback';
export type MoveOrder = { goal: string; append?: boolean; source: MoveSource };

export function manualOrder(
  s: ConstructionState,
  c: ConstructionContext,
  n: string,
  ids: Set<number>,
  goal: string,
  append: boolean,
  source: MoveSource = 'manual',
) {
  return issueMovementOrders(s, c, new Map([...ids].map((id) => [id, { goal, append, source }])), n);
}

function remainingStops(u: Corps) {
  const destination = u.march?.path.at(-1) ?? u.target;
  return u.march?.stops ?? (destination ? [destination] : []);
}

export function issueMovementOrders(
  s: ConstructionState,
  c: ConstructionContext,
  orders: ReadonlyMap<number, MoveOrder>,
  nation?: string,
) {
  const army = s.army;
  if (!army || !orders.size) return s;
  const stationed = new Map<string, Set<string>>();
  for (const u of army.corps) {
    const nations = stationed.get(u.location) ?? new Set<string>();
    nations.add(u.nation);
    stationed.set(u.location, nations);
  }
  let changed = false;
  const corps = army.corps.map((u) => {
    const order = orders.get(u.id);
    if (!order || (nation && u.nation !== nation) || u.retreat?.tick === s.tick) return u;
    const { goal, append, source } = order;
    const keepOrder = append && !(source === 'manual' && u.planOrder);
    const existing = keepOrder ? (u.march?.path ?? (u.target ? [u.target] : [])) : [];
    const stops = keepOrder ? remainingStops(u) : [];
    const from = stops.at(-1) ?? u.location;
    const friendlyOnly = source === 'fallback';
    const route = movementPath(s, c, u, from, goal, friendlyOnly);
    if (!route) return u;
    const path = stops.length && !existing.length ? [] : [...existing, ...route];
    const first = path[0];
    const holder = army.control[first] ?? army.annexed?.[first] ?? c.profiles.get(first)?.ownerId;
    const target =
      first &&
      !isSeaLeg(c, u.location, first) &&
      relation(s, c, u.nation, first) === 'enemy' &&
      [...(stationed.get(first) ?? [])].some((n) => n !== u.nation && defensePartner(s, holder, n))
        ? first
        : undefined;
    const pending = [...stops, ...(goal === from ? [] : [goal])];
    const updated: Corps = {
      ...u,
      target,
      march:
        path.length || pending.length
          ? {
              path,
              elapsed: first && first === u.march?.path[0] ? u.march.elapsed : 0,
              ...(pending.length > 1 || (!path.length && pending.length) ? { stops: pending } : {}),
              ...(friendlyOnly ? { friendlyOnly } : {}),
            }
          : undefined,
    };
    if (source === 'manual') delete updated.planOrder;
    else updated.planOrder = true;
    changed = true;
    return updated;
  });
  return changed ? { ...s, army: { ...army, corps } } : s;
}

function canTraverse(
  s: ConstructionState,
  c: ConstructionContext,
  u: Corps,
  from: string,
  to: string,
  friendlyOnly = false,
) {
  const side = relation(s, c, u.nation, to);
  if (side === 'neutral' || (friendlyOnly && side === 'enemy')) return false;
  return !isSeaLeg(c, from, to) || usableSeaLeg(s, c, u, from, to);
}

function reroute(s: ConstructionState, c: ConstructionContext, u: Corps) {
  const stops = remainingStops(u).filter((id, i) => i > 0 || id !== u.location);
  const friendlyOnly = u.march?.friendlyOnly;
  delete u.target;
  if (!stops.length) {
    delete u.march;
    return;
  }
  const path = movementPath(s, c, u, u.location, stops[0], !!friendlyOnly);
  u.march = {
    path: path ? [...path] : [],
    elapsed: 0,
    stops,
    ...(friendlyOnly ? { friendlyOnly } : {}),
  };
}

// Called on the tick's private army copy. Enemy entry waits for combat resolution.
export function advanceMarches(s: ConstructionState, c: ConstructionContext) {
  const a = s.army!;
  for (const u of a.corps) {
    if (!u.march) continue;
    let id = u.march.path[0];
    if (!id || !canTraverse(s, c, u, u.location, id, u.march.friendlyOnly)) {
      reroute(s, c, u);
      id = u.march?.path[0] ?? '';
      if (!id || !u.march) continue;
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
      if (u.march.elapsed === duration) a.control[id] = liberatedController(s, c, id, u.nation);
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
    if (u.march.stops?.[0] === id) u.march.stops.shift();
    if (!u.march.path.length && !u.march.stops?.length) delete u.march;
  }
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
  const reachableByLand = (start: string) => {
    const visited = new Set([start]);
    for (const id of visited)
      for (const adjacent of c.profiles.get(id)?.neighborIds ?? []) {
        if (visited.has(adjacent)) continue;
        const side = relation(s, c, u.nation, adjacent);
        if (side === 'home' || side === 'ally') visited.add(adjacent);
      }
    return visited;
  };
  const fromLand = reachableByLand(from);
  const goalLand = landing ? undefined : reachableByLand(goal);
  const nearest = (id: string) =>
    [...ports].sort(
      (a, b) =>
        distance(c.profiles.get(id)?.center, a.center) - distance(c.profiles.get(id)?.center, b.center),
    );
  const land = (a: string, b: string) => {
    return fastestRoute(s, c, u, a, b, true);
  };
  const arrivals = goalLand ? nearest(goal).filter((port) => goalLand.has(port.id)) : [];
  if (!landing && !arrivals.length) return null;
  const arrivalRoutes = new Map<string, string[] | null>();
  for (const departure of nearest(from).filter((port) => fromLand.has(port.id))) {
    const first = land(from, departure.id);
    if (!first) continue;
    const reachable = (id: string) => {
      const end = c.profiles.get(id)?.center;
      return !departure.center || !end || Number.isFinite(seaDistance(departure.center, end));
    };
    if (landing && reachable(goal) && isSeaLeg(c, departure.id, goal)) return [...first, goal];
    if (landing) continue;
    for (const arrival of arrivals) {
      if (arrival === departure || !isSeaLeg(c, departure.id, arrival.id)) continue;
      if (!reachable(arrival.id)) continue;
      if (!arrivalRoutes.has(arrival.id)) arrivalRoutes.set(arrival.id, land(arrival.id, goal));
      const end = arrivalRoutes.get(arrival.id);
      if (end) return [...first, arrival.id, ...end];
    }
  }
  return null;
}
