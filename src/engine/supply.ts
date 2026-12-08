import type { ConstructionContext, ConstructionState } from '../types/construction';
import type { Corps } from '../types/army';
import {
  capitals,
  edgeKey,
  majorHub,
  network,
  pathsFrom,
  railwayTick,
  supplyTech,
  supplyAccess,
  territory,
} from './railway.ts';

export function supplyTick(s: ConstructionState, c: ConstructionContext) {
  const net = railwayTick(s, c),
    deliveries: typeof net.deliveries = {};
  const active = new Map<string, Set<string>>();
  for (const u of s.army?.corps ?? []) {
    const id = c.profiles.get(u.location)?.stateId ?? u.location;
    const nations = active.get(id) ?? new Set<string>();
    nations.add(u.nation);
    active.set(id, nations);
  }
  const hubs = [...c.profiles.values()].filter(
    (p) =>
      active.has(p.stateId ?? p.id) &&
      (majorHub(p) || s.provinces[p.id]?.factorySlots.some((f) => f.type === 'SUPPLY_DEPOT')),
  );
  const nations = new Map<string, ReturnType<typeof pathsFrom>>();
  const seats = capitals(c);
  for (const p of hubs) {
    const holder = territory(s, c, p.id);
    const candidates = [...active.get(p.stateId ?? p.id)!].sort(
      (a, b) => Number(b === holder) - Number(a === holder),
    );
    let n: string | undefined, route: string[] | undefined;
    for (const candidate of candidates) {
      const capital = seats.get(candidate);
      if (!capital || territory(s, c, capital) !== candidate || !supplyAccess(s, c, candidate, p.id))
        continue;
      if (!nations.has(candidate))
        nations.set(
          candidate,
          pathsFrom(c, capital, (id) => supplyAccess(s, c, candidate, id), net.rails),
        );
      const candidateRoute = nations.get(candidate)!(p.id);
      if (candidateRoute.length) {
        n = candidate;
        route = candidateRoute;
        break;
      }
    }
    if (!n) continue;
    if (!route?.length) continue;
    const previous = net.deliveries[p.id];
    const same = previous?.nation === n && previous.route.join('|') === route.join('|');
    const duration = Math.max(1, route.length - 1);
    const progress = (same ? previous.progress : 0) + 1;
    const level =
      route.length === 1
        ? 6
        : Math.min(...route.slice(1).map((id, i) => net.rails[edgeKey(route[i], id)].level));
    const cap = Math.min(100, 50 + 10 * (level - 1) + 10 * supplyTech(s, n));
    deliveries[p.id] = {
      nation: n,
      route,
      progress: progress % duration,
      stock: progress >= duration ? cap : same ? Math.min(previous.stock, cap) : 0,
    };
  }
  return { ...s, supply: { ...net, deliveries } };
}
const fields = new WeakMap<
  NonNullable<ConstructionState['supply']>,
  { values: Map<string, number>; rates: Map<string, number> }
>();
export function supplyField(s: ConstructionState, c: ConstructionContext) {
  const values = new Map<string, number>();
  if (!s.supply) return values;
  const existing = fields.get(s.supply);
  if (existing) return existing.values;
  const rates = new Map<string, number>();
  const falloff = [100, 100, 100, 60, 30, 12, 4];
  for (const [id, d] of Object.entries(s.supply.deliveries)) {
    if (!d.stock || !supplyAccess(s, c, d.nation, id)) continue;
    const queue: [string, number][] = [[id, 0]],
      seen = new Set([id]);
    for (let i = 0; i < queue.length; i++) {
      const [p, dist] = queue[i];
      values.set(p, Math.max(values.get(p) ?? 0, falloff[dist]));
      rates.set(p, Math.max(rates.get(p) ?? 0, (falloff[dist] * d.stock) / 100));
      if (dist + 1 === falloff.length) continue;
      for (const q of c.profiles.get(p)?.neighborIds ?? []) {
        if (seen.has(q) || !supplyAccess(s, c, d.nation, q)) continue;
        seen.add(q);
        queue.push([q, dist + 1]);
      }
    }
  }
  fields.set(s.supply, { values, rates });
  return values;
}
export function unitSupply(s: ConstructionState, c: ConstructionContext, u: Corps) {
  if (!s.supply) return 100;
  const raw = supplyAccess(s, c, u.nation, u.location) ? (supplyField(s, c).get(u.location) ?? 0) : 0;
  return (
    raw + (100 - raw) * Math.min(1, u.support.includes('logistics') ? supplyTech(s, u.nation) * 0.1 : 0)
  );
}

export function reinforcementRate(s: ConstructionState, c: ConstructionContext, u: Corps) {
  if (!s.supply) return 1;
  const efficiency = unitSupply(s, c, u);
  const rate = fields.get(s.supply)?.rates.get(u.location) ?? 0;
  return Math.min(efficiency, rate) / 100;
}
