import type { ConstructionContext, ConstructionState } from '../types/construction';
import type { SupplyState, RailEdge } from '../types/supply';
import { subjectTrade } from '../data/subjects.ts';
const initialCache = new WeakMap<ConstructionContext, SupplyState>();
const capitalCache = new WeakMap<ConstructionContext, Map<string, string>>();
export const edgeKey = (a: string, b: string) => (a < b ? a + '|' + b : b + '|' + a);
export const territory = (s: ConstructionState, c: ConstructionContext, id: string) =>
  s.army?.control[id] ?? s.army?.annexed?.[id] ?? c.profiles.get(id)?.ownerId;
export function supplyAccess(s: ConstructionState, c: ConstructionContext, n: string, id: string) {
  const owner = territory(s, c, id),
    nation = s.resources?.nations[n];
  return (
    owner === n ||
    !!(
      owner &&
      !nation?.atWarWith.includes(owner) &&
      (subjectTrade(n, owner, s.army) || nation?.transitAllies.includes(owner))
    )
  );
}
export function pathsFrom(
  c: ConstructionContext,
  start: string | string[],
  allowed: (id: string) => boolean,
  rail?: Readonly<Record<string, RailEdge>>,
  ports?: ReadonlySet<string>,
  canDepart = (_id: string) => true,
) {
  const past = new Map<string, string | null>();
  const queue = typeof start === 'string' ? [start] : [...start];
  for (const id of queue) past.set(id, null);
  let seaReached = false;
  for (let i = 0; i < queue.length; i++) {
    const node = queue[i];
    for (const n of c.profiles.get(node)?.neighborIds ?? []) {
      if (past.has(n) || !allowed(n) || (rail && !rail[edgeKey(node, n)])) continue;
      past.set(n, node);
      queue.push(n);
    }
    if (!seaReached && ports?.has(node) && canDepart(node)) {
      seaReached = true;
      for (const n of ports) {
        if (past.has(n) || !allowed(n)) continue;
        past.set(n, node);
        queue.push(n);
      }
    }
  }
  return (end: string) => {
    if (!past.has(end)) return [];
    const route = [end];
    for (let id = past.get(end); id; id = past.get(id)) route.push(id);
    return route.reverse();
  };
}
export function capitals(c: ConstructionContext) {
  const cached = capitalCache.get(c);
  if (cached) return cached;
  const caps = new Map<string, string>();
  for (const p of c.profiles.values())
    if (p.victoryPoints === 5 && !caps.has(p.ownerId)) caps.set(p.ownerId, p.id);
  capitalCache.set(c, caps);
  return caps;
}
export const majorHub = (p: { urbanTier: string; victoryPoints?: number }) =>
  p.urbanTier === 'METROPOLIS' || p.victoryPoints === 5;
export const portLevel = (s: ConstructionState, id: string) => s.provinces[id]?.works.NAVAL_PORT ?? 0;
export const isSupplyHub = (
  s: ConstructionState,
  p: { id: string; urbanTier: string; victoryPoints?: number; europeanMetropolis?: boolean },
) =>
  p.victoryPoints === 5 ||
  (!p.europeanMetropolis && majorHub(p)) ||
  portLevel(s, p.id) > 0 ||
  !!s.provinces[p.id]?.factorySlots.some((f) => f.type === 'SUPPLY_DEPOT');
function add(rails: Record<string, RailEdge>, route: string[], upgrade: boolean) {
  for (let i = 1; i < route.length; i++) {
    const a = route[i - 1],
      b = route[i],
      key = edgeKey(a, b);
    rails[key] = {
      a,
      b,
      level: Math.min(6, upgrade ? (rails[key]?.level ?? 0) + 1 : (rails[key]?.level ?? 1)),
    };
  }
}
export function initialSupply(c: ConstructionContext) {
  const existing = initialCache.get(c);
  if (existing) return existing;
  const rails: Record<string, RailEdge> = {};
  for (const [n, cap] of capitals(c)) {
    const path = pathsFrom(c, cap, (id) => c.profiles.get(id)?.ownerId === n);
    for (const p of c.profiles.values())
      if (p.ownerId === n && majorHub(p)) add(rails, path(p.id), false);
  }
  const supply: SupplyState = { rails, jobs: [], deliveries: {} };
  initialCache.set(c, supply);
  return supply;
}
export const network = (s: ConstructionState, c: ConstructionContext) => s.supply ?? initialSupply(c);
export function seedRailConnections(s: ConstructionState, c: ConstructionContext, routes: string[][]) {
  const supply = network(s, c);
  const rails = { ...supply.rails };
  for (const route of routes) add(rails, route, false);
  return { ...s, supply: { ...supply, rails } };
}
export function connectStartingPorts(
  net: SupplyState,
  c: ConstructionContext,
  ports: ReadonlySet<string>,
) {
  if (net.portsInitialized === 2) return net;
  const rails = { ...net.rails };
  const byOwner = new Map<string, ReturnType<typeof pathsFrom>>();
  const seats = capitals(c);
  for (const port of ports) {
    if (net.portsInitialized && !c.profiles.get(port)?.portName) continue;
    const owner = c.profiles.get(port)?.ownerId;
    const capital = owner && seats.get(owner);
    if (!owner || !capital) continue;
    if (!byOwner.has(owner))
      byOwner.set(
        owner,
        pathsFrom(c, capital, (id) => c.profiles.get(id)?.ownerId === owner),
      );
    add(rails, byOwner.get(owner)!(port), false);
  }
  return { ...net, rails, portsInitialized: 2 as const };
}
export function railPlan(s: ConstructionState, c: ConstructionContext, n: string, stops: string[]) {
  const paths: string[][] = [];
  // Keep manual waypoints in click order and use the fewest province crossings per leg.
  for (let i = 1; i < stops.length; i++) {
    const path = pathsFrom(c, stops[i - 1], (id) => supplyAccess(s, c, n, id))(stops[i]);
    if (path.length < 2) return [];
    paths.push(path);
  }
  return paths;
}
const tech = (s: ConstructionState, n: string, branch: string) =>
  (s.research?.[n]?.completed ?? []).filter((id) => id.startsWith('science:' + branch + ':')).length;
export const supplyTech = (s: ConstructionState, n: string) => tech(s, n, 'LOGISTICS_TECH');
export function queueRail(
  s: ConstructionState,
  c: ConstructionContext,
  n: string,
  stops: string[],
): ConstructionState {
  if (stops.length < 2 || stops.some((id) => !supplyAccess(s, c, n, id))) return s;
  const paths = railPlan(s, c, n, stops);
  if (!paths.length) return s;
  const cost = paths.reduce((sum, p) => sum + p.length - 1, 0) * 4;
  return {
    ...s,
    nextId: s.nextId + 1,
    queue: [
      ...s.queue,
      {
        id: 'job-' + s.nextId,
        nationId: n,
        provinceId: stops[0],
        operation: 'rail',
        buildingType: 'INFRASTRUCTURE',
        railPaths: paths,
        totalCostIC: cost,
        investedIC: 0,
      },
    ],
  };
}
export function completeRail(s: ConstructionState, c: ConstructionContext, paths: string[][]) {
  const net = network(s, c),
    rails = { ...net.rails },
    done = new Set<string>();
  for (const p of paths)
    for (let i = 1; i < p.length; i++) {
      const key = edgeKey(p[i - 1], p[i]);
      if (done.has(key)) continue;
      done.add(key);
      add(rails, [p[i - 1], p[i]], true);
    }
  return { ...net, rails };
}
export function migrateRailJobs(s: ConstructionState) {
  const past = s.supply?.jobs;
  if (!past?.length) return s;
  const queue = [
    ...s.queue,
    ...past.map((j) => ({
      id: 'job-' + j.id,
      provinceId: j.paths[0][0],
      nationId: j.nation,
      operation: 'rail' as const,
      buildingType: 'INFRASTRUCTURE' as const,
      railPaths: j.paths,
      totalCostIC: j.total,
      investedIC: Math.max(0, j.total - j.remaining),
    })),
  ];
  return { ...s, queue, supply: { ...s.supply!, jobs: [] } };
}
export function validRailPaths(c: ConstructionContext, paths: unknown) {
  return (
    Array.isArray(paths) &&
    paths.length > 0 &&
    paths.every(
      (path) =>
        Array.isArray(path) &&
        path.length >= 2 &&
        path.every(
          (id, i) =>
            typeof id === 'string' &&
            c.profiles.has(id) &&
            (i === 0 || c.profiles.get(path[i - 1])?.neighborIds.includes(id)),
        ),
    )
  );
}
