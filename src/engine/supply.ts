import type { ConstructionContext, ConstructionState } from '../types/construction';
import type { Corps } from '../types/army';
import { subjectTrade } from '../data/subjects.ts';
import { seasonalSupply, supplyMonth, supplyTerrainFactor } from './supply-terrain.ts';
import { homePort, naturalSeaLeg, seaSupplyEditor } from './sea-supply.ts';
import {
  capitals,
  connectStartingPorts,
  edgeKey,
  isSupplyHub,
  network,
  pathsFrom,
  portLevel,
  supplyTech,
  supplyAccess,
  territory,
} from './railway.ts';

export function supplyTick(s: ConstructionState, c: ConstructionContext) {
  const ports = new Set(
    Object.values(s.provinces)
      .filter((p) => portLevel(s, p.id) > 0)
      .map((p) => p.id),
  );
  const net = connectStartingPorts(network(s, c), c, ports),
    deliveries: typeof net.deliveries = {};
  const active = new Map<string, Set<string>>();
  const nearby = new Map<string, Set<string>>();
  const visited = new Set<string>();
  const addActive = (map: Map<string, Set<string>>, id: string, nation: string) => {
    const nations = map.get(id) ?? new Set<string>();
    nations.add(nation);
    map.set(id, nations);
  };
  for (const u of s.army?.corps ?? []) {
    const key = u.nation + ':' + u.location;
    if (visited.has(key)) continue;
    visited.add(key);
    const p = c.profiles.get(u.location);
    addActive(active, p?.stateId ?? u.location, u.nation);
    addActive(nearby, u.location, u.nation);
    for (const id of p?.neighborIds ?? []) {
      if (!supplyAccess(s, c, u.nation, id)) continue;
      addActive(nearby, id, u.nation);
      for (const next of c.profiles.get(id)?.neighborIds ?? []) addActive(nearby, next, u.nation);
    }
  }
  const nations = new Map<string, ReturnType<typeof pathsFrom>>();
  const editors = new Map<string, ReturnType<typeof seaSupplyEditor>>();
  const requested = new Map<string, Map<string, { key: string; from: string; to: string }>>();
  for (const [nation, orders] of Object.entries(net.seaOrders ?? {})) {
    const editor = seaSupplyEditor(s, c, nation, net);
    editors.set(nation, editor);
    for (const [key, order] of Object.entries(orders)) {
      if (!editor.valid(order)) continue;
      const routes = requested.get(order.to) ?? new Map();
      routes.set(nation, { key, ...order });
      requested.set(order.to, routes);
    }
  }
  const seats = [...new Map([...capitals(c), ...Object.entries(s.army?.capitals ?? {})])].filter(
    ([n, id]) => territory(s, c, id) === n,
  );
  for (const p of c.profiles.values()) {
    const regional = active.get(p.stateId ?? p.id);
    const local = nearby.get(p.id);
    const manual = requested.get(p.id);
    if ((!regional && !local && !manual) || !isSupplyHub(s, p)) continue;
    const holder = territory(s, c, p.id);
    const candidates = [
      ...new Set([...(regional ?? []), ...(local ?? []), ...(manual?.keys() ?? [])]),
    ].sort((a, b) => Number(b === holder) - Number(a === holder));
    let n: string | undefined, route: string[] | undefined;
    let sea: ReturnType<typeof naturalSeaLeg>;
    for (const candidate of candidates) {
      if (!supplyAccess(s, c, candidate, p.id)) continue;
      if (!editors.has(candidate)) editors.set(candidate, seaSupplyEditor(s, c, candidate, net));
      if (!nations.has(candidate)) {
        const allowed = (id: string) => supplyAccess(s, c, candidate, id);
        const sources = seats.filter(
          ([owner, id]) =>
            (owner === candidate || subjectTrade(candidate, owner, s.army)) && allowed(id),
        );
        nations.set(
          candidate,
          pathsFrom(
            c,
            sources.map(([, id]) => id),
            allowed,
            net.rails,
            ports,
            (id) => homePort(s, c, candidate, id),
          ),
        );
      }
      let candidateRoute = nations.get(candidate)!(p.id);
      const editor = editors.get(candidate)!;
      const landing = editor.landing(p.id, ports);
      if (landing) candidateRoute = editor.route(landing, p.id);
      const natural = landing ?? naturalSeaLeg(candidateRoute, net.rails);
      const order = manual?.get(candidate) ?? (natural && net.seaOrders?.[candidate]?.[natural.key]);
      if (order && editor.valid(order)) {
        candidateRoute = editor.route(order, p.id);
        sea = { ...order, key: manual?.get(candidate)?.key ?? natural!.key };
      } else sea = natural;
      if (candidateRoute.length) {
        n = candidate;
        route = candidateRoute;
        break;
      }
    }
    if (!n || !route?.length) continue;
    const previous = net.deliveries[p.id];
    const same =
      previous?.nation === n &&
      previous.route.join('|') === route.join('|') &&
      previous.sea?.from === sea?.from &&
      previous.sea?.to === sea?.to;
    let duration = 0;
    let level = 6;
    let terrainFactor = 1;
    for (let i = 1; i < route.length; i++) {
      const a = route[i - 1],
        b = route[i];
      const rail = sea?.from === a && sea.to === b ? undefined : net.rails[edgeKey(a, b)];
      duration += rail ? 1 : 2;
      if (rail) terrainFactor *= supplyTerrainFactor(c, a, b, true);
      level = Math.min(level, rail?.level ?? Math.min(portLevel(s, a), portLevel(s, b)));
    }
    duration = Math.max(1, duration);
    const fresh =
      !same &&
      s.tick > 0 &&
      s.provinces[p.id]?.factorySlots.some((f) => f.type === 'SUPPLY_DEPOT' && f.completedAt === s.tick);
    const progress = (same ? previous.progress : 0) + (fresh ? 0 : 1);
    const cap = Math.min(100, 50 + 10 * (level - 1) + 10 * supplyTech(s, n)) * terrainFactor;
    deliveries[p.id] = {
      nation: n,
      route,
      sea,
      progress: progress % duration,
      stock: progress >= duration ? cap : same ? Math.min(previous.stock, cap) : 0,
      terrainFactor,
    };
  }
  const next = { ...s, supply: { ...net, deliveries } };
  if (!s.army?.corps.length) return next;
  let changed = false;
  const corps = s.army.corps.map((unit) => {
    const coverage = localSupply(next, c, unit);
    const reserve = Math.max(0, Math.min(100, unit.supplyReserve ?? 100));
    const size =
      (unit.formation?.line.length ?? 1) + (unit.formation?.support.length ?? unit.support.length) / 2;
    const usesVehicles = unit.formation?.line.length
      ? unit.formation.line.some((b) => b.weapon === 'ARMOR' || b.motorized)
      : ['armor', 'motor', 'mechanized'].includes(unit.type);
    const consumption = Math.max(2, 3 * size) * (usesVehicles ? 1.5 : 1);
    const remaining =
      coverage < reserve ? Math.max(coverage, reserve - consumption * (1 - coverage / 100)) : coverage;
    if (remaining === unit.supplyReserve) return unit;
    changed = true;
    return { ...unit, supplyReserve: remaining };
  });
  return changed ? { ...next, army: { ...s.army, corps } } : next;
}
const fields = new WeakMap<
  NonNullable<ConstructionState['supply']>,
  {
    tick: number;
    values: Map<string, number>;
    rates: Map<string, number>;
    losses: Map<string, { terrain: number; season: number }>;
  }
>();
export function supplyField(s: ConstructionState, c: ConstructionContext) {
  if (!s.supply) return new Map<string, number>();
  const existing = fields.get(s.supply);
  if (existing?.tick === s.tick) return existing.values;
  const values = new Map<string, number>();
  const month = supplyMonth(s.tick);
  const rates = new Map<string, number>();
  const losses = new Map<string, { terrain: number; season: number }>();
  const baseline = [100, 100, 100, 60, 30, 12, 4];
  for (const [id, d] of Object.entries(s.supply.deliveries)) {
    if (!d.stock || !supplyAccess(s, c, d.nation, id)) continue;
    const falloff = [100, ...Array<number>(supplyTech(s, d.nation)).fill(100), ...baseline.slice(1)];
    const hubSeason = seasonalSupply(c, id, month);
    let frontier = new Map([[id, 1]]);
    const best = new Map<string, number>();
    for (let dist = 0; frontier.size && dist < falloff.length; dist++) {
      const next = new Map<string, number>();
      for (const [p, factor] of frontier) {
        if (factor <= (best.get(p) ?? 0)) continue;
        best.set(p, factor);
        const season = Math.min(hubSeason, seasonalSupply(c, p, month));
        const coverage = falloff[dist] * factor * season;
        const afterTerrain = falloff[dist] * factor * (d.terrainFactor ?? 1);
        const final = afterTerrain * season;
        if (final > (values.get(p) ?? 0)) {
          values.set(p, final);
          losses.set(p, { terrain: falloff[dist] - afterTerrain, season: afterTerrain - final });
        }
        rates.set(p, Math.max(rates.get(p) ?? 0, (coverage * d.stock) / 100));
        if (dist + 1 === falloff.length) continue;
        for (const q of c.profiles.get(p)?.neighborIds ?? []) {
          if (!supplyAccess(s, c, d.nation, q)) continue;
          const reach = factor * supplyTerrainFactor(c, p, q);
          if (reach > Math.max(best.get(q) ?? 0, next.get(q) ?? 0)) next.set(q, reach);
        }
      }
      frontier = next;
    }
  }
  fields.set(s.supply, { tick: s.tick, values, rates, losses });
  return values;
}

export function averageSupply(s: ConstructionState, c: ConstructionContext, ids: readonly string[]) {
  const values = supplyField(s, c);
  const losses = s.supply && fields.get(s.supply)?.losses;
  const totals = { terrain: 0, season: 0, final: 0, connected: 0 };
  for (const id of ids) {
    const loss = losses?.get(id);
    if (!loss) continue;
    totals.terrain += loss.terrain;
    totals.season += loss.season;
    totals.final += values.get(id) ?? 0;
    totals.connected++;
  }
  const count = ids.length || 1;
  return {
    terrain: totals.terrain / count,
    season: totals.season / count,
    final: totals.final / count,
    connected: totals.connected,
  };
}
function localSupply(s: ConstructionState, c: ConstructionContext, u: Corps) {
  return supplyAccess(s, c, u.nation, u.location) ? (supplyField(s, c).get(u.location) ?? 0) : 0;
}
export function unitStock(s: ConstructionState, c: ConstructionContext, u: Corps) {
  return !s.supply ? 100 : Math.max(localSupply(s, c, u), u.supplyReserve ?? 0);
}
export function unitSupply(s: ConstructionState, c: ConstructionContext, u: Corps) {
  const raw = unitStock(s, c, u);
  return (
    raw + (100 - raw) * Math.min(1, u.support.includes('logistics') ? supplyTech(s, u.nation) * 0.1 : 0)
  );
}

export function reinforcementRate(s: ConstructionState, c: ConstructionContext, u: Corps) {
  if (!s.supply) return 1;
  const efficiency = localSupply(s, c, u);
  const rate = fields.get(s.supply)?.rates.get(u.location) ?? 0;
  return Math.min(efficiency, rate) / 100;
}
