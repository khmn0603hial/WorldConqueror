import type { ConstructionContext, ConstructionState } from '../types/construction';
import type { SeaSupplyRoute, SupplyState } from '../types/supply';
import { capitals, edgeKey, network, pathsFrom, portLevel, supplyAccess, territory } from './railway.ts';
import { seaDistance } from './sea-regions.ts';

export function homePort(s: ConstructionState, c: ConstructionContext, nation: string, id: string) {
  const p = c.profiles.get(id);
  return (
    p?.ownerId === nation &&
    p.homeland !== false &&
    portLevel(s, id) > 0 &&
    territory(s, c, id) === nation
  );
}

export function seaSupplyEditor(
  s: ConstructionState,
  c: ConstructionContext,
  nation: string,
  net: SupplyState,
) {
  const capital = s.army?.capitals?.[nation] ?? capitals(c).get(nation);
  const allowed = (id: string) => supplyAccess(s, c, nation, id);
  let fromCapital: ReturnType<typeof pathsFrom> | undefined;
  const origin = (id: string) => {
    if (!capital || territory(s, c, capital) !== nation) return [];
    fromCapital ??= pathsFrom(c, capital, allowed, net.rails);
    return fromCapital(id);
  };
  const branches = new Map<string, ReturnType<typeof pathsFrom>>();
  const valid = ({ from, to }: SeaSupplyRoute) =>
    from !== to &&
    homePort(s, c, nation, from) &&
    origin(from).length > 0 &&
    portLevel(s, to) > 0 &&
    allowed(to);
  return {
    valid,
    departures(ids: string[]) {
      return ids.filter((id) => homePort(s, c, nation, id) && origin(id).length);
    },
    landing(to: string, ports: ReadonlySet<string>) {
      if (
        !ports.has(to) ||
        c.profiles.get(to)?.ownerId === nation ||
        territory(s, c, to) !== nation ||
        origin(to).length
      )
        return;
      const destination = c.profiles.get(to)?.center;
      let from: string | undefined;
      let distance = Infinity;
      for (const id of ports) {
        if (!homePort(s, c, nation, id) || !origin(id).length) continue;
        const source = c.profiles.get(id)?.center;
        const cost = source && destination ? seaDistance(source, destination) : 0;
        if (cost >= distance) continue;
        from = id;
        distance = cost;
      }
      if (from) return { key: to, from, to };
    },
    route(order: SeaSupplyRoute, destination: string) {
      if (!branches.has(order.to)) branches.set(order.to, pathsFrom(c, order.to, allowed, net.rails));
      const arrival = branches.get(order.to)!(destination);
      return arrival.length ? [...origin(order.from), ...arrival] : [];
    },
  };
}

export function setSeaSupplyRoute(
  s: ConstructionState,
  c: ConstructionContext,
  nation: string,
  key: string,
  order: SeaSupplyRoute | null,
) {
  const supply = network(s, c);
  const orders = { ...supply.seaOrders?.[nation] };
  const known =
    orders[key] ||
    Object.values(supply.deliveries).some((d) => d.nation === nation && d.sea?.key === key);
  if (!known || (order && !seaSupplyEditor(s, c, nation, supply).valid(order))) return s;
  if (order) orders[key] = order;
  else delete orders[key];
  return { ...s, supply: { ...supply, seaOrders: { ...supply.seaOrders, [nation]: orders } } };
}

export function naturalSeaLeg(route: string[], rails: SupplyState['rails']) {
  for (let i = 1; i < route.length; i++)
    if (!rails[edgeKey(route[i - 1], route[i])])
      return { from: route[i - 1], to: route[i], key: route[i] };
}
