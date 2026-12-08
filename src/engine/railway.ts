import type { ConstructionContext, ConstructionState } from '../types/construction';
import type { SupplyState, RailEdge } from '../types/supply';
const initialCache = new WeakMap<ConstructionContext, SupplyState>();
export const edgeKey = (a: string, b: string) => (a < b ? a + '|' + b : b + '|' + a);
export const territory = (s: ConstructionState, c: ConstructionContext, id: string) =>
  s.army?.control[id] ?? c.profiles.get(id)?.ownerId;
export function supplyAccess(s: ConstructionState, c: ConstructionContext, n: string, id: string) {
  const owner = territory(s, c, id),
    nation = s.resources?.nations[n];
  return (
    owner === n ||
    !!(owner && nation?.transitAllies.includes(owner) && !nation.atWarWith.includes(owner))
  );
}
export function pathsFrom(
  c: ConstructionContext,
  start: string,
  allowed: (id: string) => boolean,
  rail?: Readonly<Record<string, RailEdge>>,
) {
  const past = new Map<string, string>(),
    queue = [start];
  past.set(start, '');
  for (let i = 0; i < queue.length; i++) {
    const node = queue[i];
    for (const n of c.profiles.get(node)?.neighborIds ?? []) {
      if (past.has(n) || !allowed(n) || (rail && !rail[edgeKey(node, n)])) continue;
      past.set(n, node);
      queue.push(n);
    }
  }
  return (end: string) => {
    if (!past.has(end)) return [];
    const route = [end];
    while (route.at(-1) !== start) route.push(past.get(route.at(-1)!)!);
    return route.reverse();
  };
}
export function capitals(c: ConstructionContext) {
  const caps = new Map<string, string>();
  for (const p of c.profiles.values())
    if (p.victoryPoints === 5 && !caps.has(p.ownerId)) caps.set(p.ownerId, p.id);
  return caps;
}
export const majorHub = (p: { urbanTier: string; victoryPoints?: number }) =>
  p.urbanTier === 'METROPOLIS' || p.victoryPoints === 5;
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
