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
  territory,
} from './railway.ts';

export function supplyTick(s: ConstructionState, c: ConstructionContext) {
  const net = railwayTick(s, c),
    deliveries: typeof net.deliveries = {};
  const active = new Set(
    (s.army?.corps ?? []).map((u) => c.profiles.get(u.location)?.stateId ?? u.location),
  );
  const hubs = [...c.profiles.values()].filter(
    (p) =>
      active.has(p.stateId ?? p.id) &&
      (majorHub(p) || s.provinces[p.id]?.factorySlots.some((f) => f.type === 'SUPPLY_DEPOT')),
  );
  const nations = new Map<string, ReturnType<typeof pathsFrom>>();
  for (const [n, capital] of capitals(c))
    if (territory(s, c, capital) === n && hubs.some((p) => territory(s, c, p.id) === n))
      nations.set(
        n,
        pathsFrom(c, capital, (id) => territory(s, c, id) === n, net.rails),
      );
  for (const p of hubs) {
    const n = territory(s, c, p.id);
    if (!n) continue;
    const route = nations.get(n)?.(p.id);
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
    if (!d.stock || territory(s, c, id) !== d.nation) continue;
    const queue: [string, number][] = [[id, 0]],
      seen = new Set([id]);
    for (let i = 0; i < queue.length; i++) {
      const [p, dist] = queue[i];
      values.set(p, Math.max(values.get(p) ?? 0, falloff[dist]));
      rates.set(p, Math.max(rates.get(p) ?? 0, (falloff[dist] * d.stock) / 100));
      if (dist + 1 === falloff.length) continue;
      for (const q of c.profiles.get(p)?.neighborIds ?? []) {
        if (seen.has(q) || territory(s, c, q) !== d.nation) continue;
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
  const raw = territory(s, c, u.location) === u.nation ? (supplyField(s, c).get(u.location) ?? 0) : 0;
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
