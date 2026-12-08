import { subjectTrade } from '../data/subjects.ts';
import { fees } from './treasury.ts';
import type { ResourceState, ResourceNation, TradeDeal } from '../types/resources';
import { RESOURCE_TYPES, TRADE_LAWS, TRADE_PRICE } from '../data/resources.ts';
const finite = (n: unknown, max = 1e9): n is number =>
  typeof n === 'number' && Number.isFinite(n) && n >= 0 && n <= max;
export function restoreResources(
  raw: unknown,
  initial: ResourceState,
  army?: import('../types/army').Army,
): ResourceState {
  if (!raw || typeof raw !== 'object') return initial;
  const saved = raw as Partial<ResourceState>;
  if (saved.version !== 1 || !saved.nations || !Array.isArray(saved.deals)) return initial;
  const nations = { ...initial.nations };
  for (const [id, n] of Object.entries(saved.nations)) {
    if (!n || !nations[id] || !Object.hasOwn(TRADE_LAWS, n.law) || !n.stockpile || !n.consumption)
      continue;
    if (
      ![n.stockpile.OIL, n.stockpile.RATIONS, ...RESOURCE_TYPES.map((r) => n.consumption[r])].every(
        (v) => finite(v),
      )
    )
      continue;
    const ids = (list: unknown) =>
      Array.isArray(list)
        ? list.filter((v): v is string => typeof v === 'string' && !!nations[v] && v !== id)
        : [];
    nations[id] = {
      law: n.law,
      treasury: finite(n.treasury) ? n.treasury : 1000,
      ...(finite(n.importPayments) ? { importPayments: n.importPayments } : {}),
      stockpile: {
        OIL: n.stockpile.OIL,
        RATIONS: n.stockpile.RATIONS,
        STEEL: finite(n.stockpile.STEEL) ? n.stockpile.STEEL : 0,
        RARE_METALS: finite(n.stockpile.RARE_METALS) ? n.stockpile.RARE_METALS : 0,
      },
      militaryManpower: finite(n.militaryManpower) ? n.militaryManpower : 0,
      feeTotals: Object.fromEntries(
        Object.keys(fees).flatMap((key) => {
          const value = n.feeTotals?.[key as keyof typeof fees];
          return finite(value) ? [[key, value]] : [];
        }),
      ),
      consumption: Object.fromEntries(
        RESOURCE_TYPES.map((r) => [r, n.consumption[r]]),
      ) as ResourceNation['consumption'],
      convoys: finite(n.convoys, 1e6) ? Math.floor(n.convoys) : 20,
      seaEfficiency: finite(n.seaEfficiency, 1) ? n.seaEfficiency : 1,
      transitAllies: ids(n.transitAllies),
      atWarWith: ids(n.atWarWith),
    };
  }
  const deals: TradeDeal[] = [],
    seen = new Set<string>(),
    ids = new Set<string>();
  for (const d of saved.deals.slice(0, 2000)) {
    if (
      !d ||
      typeof d.id !== 'string' ||
      d.id.length > 100 ||
      ids.has(d.id) ||
      !nations[d.importerId] ||
      !nations[d.exporterId] ||
      d.importerId === d.exporterId ||
      !RESOURCE_TYPES.includes(d.resourceType) ||
      !finite(d.units, 1e6) ||
      !d.units ||
      d.units % 8 ||
      !['LAND', 'SEA'].includes(d.routeType) ||
      !finite(d.efficiency, 1)
    )
      continue;
    const key = `${d.importerId}:${d.exporterId}:${d.resourceType}`;
    if (seen.has(key)) continue;
    seen.add(key);
    ids.add(d.id);
    const price = subjectTrade(d.importerId, d.exporterId, army) ? 0 : d.units / 8;
    deals.push({
      id: d.id,
      importerId: d.importerId,
      exporterId: d.exporterId,
      resourceType: d.resourceType,
      units: d.units,
      paidCivilianIC: price * TRADE_PRICE.civilianFactories,
      paidCurrencyPerDay: price * TRADE_PRICE.currencyPerDay,
      routeType: d.routeType,
      efficiency: d.efficiency,
    });
  }
  const nextId = Math.max(
    1,
    finite(saved.nextId) ? Math.floor(saved.nextId) : 1,
    ...deals.map((d) => Number(/^trade-(\d+)$/.exec(d.id)?.[1] ?? 0) + 1),
  );
  return { ...initial, version: 1, nextId, nations, deals };
}
