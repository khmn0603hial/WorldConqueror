import type { ResourceGameState, TradeDeal } from '../types/resources';
export function tradeRoute(
  game: ResourceGameState,
  importerId: string,
  exporterId: string,
  ports?: ReadonlySet<string>,
) {
  const importer = game.resources.nations[importerId];
  const exporter = game.resources.nations[exporterId];
  const blocked =
    !importer ||
    !exporter ||
    importerId === exporterId ||
    importer.atWarWith.includes(exporterId) ||
    exporter.atWarWith.includes(importerId);
  if (blocked) return { routeType: 'SEA' as const, efficiency: 0, reason: '교역 불가' };
  const allowed = new Set([
    importerId,
    exporterId,
    ...importer.transitAllies.filter(
      (id) =>
        !importer.atWarWith.includes(id) && !game.resources.nations[id]?.atWarWith.includes(importerId),
    ),
  ]);
  const seen = new Set([importerId]),
    queue = [importerId];
  for (let i = 0; i < queue.length; i++)
    for (const id of game.landBorders[queue[i]] ?? []) {
      if (!allowed.has(id) || seen.has(id)) continue;
      if (id === exporterId) return { routeType: 'LAND' as const, efficiency: 1, reason: '' };
      seen.add(id);
      queue.push(id);
    }
  ports ??= game.ports;
  const port = (nation: string) =>
    ports
      ? ports.has(nation)
      : Object.values(game.provinces).some(
          (p) =>
            p.controllerId === nation &&
            p.coastal &&
            (game.construction.provinces[p.id]?.works.NAVAL_PORT ?? 0) > 0,
        );
  if (!port(importerId) || !port(exporterId))
    return { routeType: 'SEA' as const, efficiency: 0, reason: '항구 필요' };
  return { routeType: 'SEA' as const, efficiency: importer.seaEfficiency, reason: '' };
}
export function routedDeals(game: ResourceGameState): (TradeDeal & { allocatedConvoys: number })[] {
  if (!game.resources.deals.length) return [];
  const convoys = new Map<string, number>();
  const ports =
    game.ports ??
    new Set(
      Object.values(game.provinces)
        .filter((p) => p.coastal && (game.construction.provinces[p.id]?.works.NAVAL_PORT ?? 0) > 0)
        .map((p) => p.controllerId),
    );
  return game.resources.deals.map((deal) => {
    const route = tradeRoute(game, deal.importerId, deal.exporterId, ports);
    let efficiency = route.efficiency,
      allocatedConvoys = 0;
    if (route.routeType === 'SEA' && !route.reason) {
      const available =
        convoys.get(deal.importerId) ?? game.resources.nations[deal.importerId]?.convoys ?? 0;
      const needed = deal.units / 8;
      allocatedConvoys = Math.min(available, needed);
      efficiency *= allocatedConvoys / needed;
      convoys.set(deal.importerId, available - allocatedConvoys);
    }
    return { ...deal, routeType: route.routeType, efficiency, allocatedConvoys };
  });
}

export function activePort(game: ResourceGameState, nation: string) {
  return Object.values(game.provinces).find(
    (p) =>
      p.coastal &&
      p.controllerId === nation &&
      (game.construction.provinces[p.id]?.works.NAVAL_PORT ?? 0) > 0,
  );
}

export function convoyUsage(game: ResourceGameState, id: string) {
  const total = game.resources.nations[id]?.convoys ?? 0;
  const used = routedDeals(game).reduce(
    (sum, d) => sum + (d.importerId === id ? d.allocatedConvoys : 0),
    0,
  );
  return { total, used, free: total - used };
}
