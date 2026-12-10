import { subjectTrade } from '../data/subjects.ts';
import { getScienceModifiers } from './science-tech.ts';
import { currencyIncome, settleTradeCurrency } from './trade-currency.ts';
export { currencyIncome } from './trade-currency.ts';
import type {
  ResourceGameState,
  ResourceAmounts,
  ResourceLedgerRow,
  ResourceState,
  ResourceType,
  TradeLaw,
  TradeResult,
} from '../types/resources';
import {
  FOOD_IMPORT_MULTIPLIER,
  RESOURCE_TYPES,
  TRADE_LAWS,
  TRADE_PRICE,
  emptyResources,
} from '../data/resources.ts';
import { routedDeals, tradeRoute } from './resource-routes.ts';
import { allDomesticResources, exportCapacity, resourceOutputMultiplier } from './resource-output.ts';
export {
  allDomesticResources,
  domesticResources,
  exportCapacity,
  provinceProduction,
  resourceOutputMultiplier,
} from './resource-output.ts';
export function effectiveTradeDeals(game: ResourceGameState, production = allDomesticResources(game)) {
  const remaining = new Map<string, number>(),
    money = new Map<string, number>(),
    factories = new Map<string, number>();
  return routedDeals(game).map((deal) => {
    const key = `${deal.exporterId}:${deal.resourceType}`;
    const domestic = production[deal.exporterId];
    const law = game.resources.nations[deal.exporterId]?.law;
    const capacity =
      remaining.get(key) ??
      (domestic && law
        ? (domestic.base[deal.resourceType] + domestic.bonus[deal.resourceType]) *
          TRADE_LAWS[law].exportShare *
          resourceOutputMultiplier(game, deal.exporterId)
        : 0);
    const delivered = Math.min(deal.units, capacity);
    remaining.set(key, Math.max(0, capacity - deal.units));
    const availableMoney =
      money.get(deal.importerId) ??
      game.resources.nations[deal.importerId].treasury + currencyIncome(deal.importerId, game) / 4;
    const availableFactories =
      factories.get(deal.importerId) ??
      game.construction.nations[deal.importerId]?.buildingCounts.CIVILIAN_COMPLEX ??
      0;
    const factoryRatio = deal.paidCivilianIC ? Math.min(1, availableFactories / deal.paidCivilianIC) : 1;
    factories.set(deal.importerId, Math.max(0, availableFactories - deal.paidCivilianIC));
    const requested =
      (deal.paidCurrencyPerDay * deal.efficiency * delivered * factoryRatio) / deal.units / 4;
    const paid = Math.min(availableMoney, requested);
    money.set(deal.importerId, availableMoney - paid);
    return {
      ...deal,
      efficiency:
        ((deal.efficiency * delivered * factoryRatio) / deal.units) * (requested ? paid / requested : 1),
    };
  });
}
export function prepareResourceEconomy(game: ResourceGameState) {
  const production = allDomesticResources(game);
  return { production, deals: effectiveTradeDeals(game, production) };
}
export function calculateNationalResources(
  nationId: string,
  game: ResourceGameState,
  economy = prepareResourceEconomy(game),
) {
  const nation = game.resources.nations[nationId];
  const { base, bonus } = economy.production[nationId] ?? {
    base: emptyResources(),
    bonus: emptyResources(),
  };
  const deals = economy.deals;
  const output = resourceOutputMultiplier(game, nationId);
  const foodReduction = getScienceModifiers(game.construction, nationId).rationUseReduction ?? 0;
  return Object.fromEntries(
    RESOURCE_TYPES.map((type) => {
      const produced = base[type] * output;
      const added = bonus[type] * output;
      const exports = (produced + added) * (nation ? TRADE_LAWS[nation.law].exportShare : 0);
      const imports =
        deals
          .filter((d) => d.importerId === nationId && d.resourceType === type)
          .reduce((sum, d) => sum + d.units * d.efficiency, 0) *
        (type === 'RATIONS' ? FOOD_IMPORT_MULTIPLIER : 1);
      const population = game.population?.[nationId] ?? 0;
      const factories = game.construction.nations[nationId]?.buildingCounts;
      const industry = factories?.MILITARY_ARSENAL ?? 0;
      const baseline =
        type === 'RATIONS'
          ? (population / 400000) * (1 - foodReduction)
          : game.population && !game.construction.production
            ? industry * { STEEL: 0.6, OIL: 0.2, RARE_METALS: 0.15 }[type]
            : 0;
      const rationed =
        type === 'RATIONS' &&
        (game.construction.economy?.[nationId]?.rationingUntil ?? 0) > game.construction.tick;
      const military = type === 'RATIONS' ? (nation?.militaryManpower ?? 0) / 1000 : 0;
      const rationFactor = 3 * (rationed ? 0.7 : 1);
      const demand = (nation?.consumption[type] ?? 0) + baseline + military;
      const consumption = type === 'RATIONS' ? demand * rationFactor : demand;
      const net = produced + added - exports + imports - consumption;
      return [
        type,
        {
          base: produced,
          bonus: added,
          exports,
          imports,
          consumption,
          militaryRations: military * rationFactor,
          net,
          shortage: net < 0,
        },
      ];
    }),
  ) as Record<ResourceType, ResourceLedgerRow>;
}
export function processResourceTick(
  game: ResourceGameState,
  productionUse: Record<string, ResourceAmounts> = {},
) {
  const nations = { ...game.resources.nations },
    economy = prepareResourceEconomy(game),
    deals = economy.deals;
  const depleted: { nationId: string; resourceType: 'OIL' | 'RATIONS' }[] = [];
  for (const [id, nation] of Object.entries(nations)) {
    const ledger = calculateNationalResources(id, game, economy),
      stockpile = { ...nation.stockpile };
    for (const type of RESOURCE_TYPES) {
      stockpile[type] = Math.max(
        0,
        Math.min(
          1e9,
          (stockpile[type] ?? 0) + (ledger[type].net - (productionUse[id]?.[type] ?? 0)) / 4,
        ),
      );
      if ((type === 'OIL' || type === 'RATIONS') && stockpile[type] === 0 && ledger[type].net < 0)
        depleted.push({ nationId: id, resourceType: type });
    }
    nations[id] = { ...nation, stockpile, ...settleTradeCurrency(game, nation, id, deals) };
  }
  return { state: { ...game.resources, nations, deals }, depleted };
}
export function setTradeLaw(nationId: string, law: TradeLaw, game: ResourceGameState): TradeResult {
  const nation = game.resources.nations[nationId];
  if (!nation || !Object.hasOwn(TRADE_LAWS, law))
    return { state: game.resources, ok: false, reason: '무역 법안 오류' };
  return {
    state: { ...game.resources, nations: { ...game.resources.nations, [nationId]: { ...nation, law } } },
    ok: true,
  };
}
export function adjustTradeDeal(
  importerId: string,
  exporterId: string,
  resourceType: ResourceType,
  units: number,
  game: ResourceGameState,
): TradeResult {
  const fail = (reason: string): TradeResult => ({ state: game.resources, ok: false, reason });
  if (!RESOURCE_TYPES.includes(resourceType) || !Number.isInteger(units) || units < 0 || units % 8 !== 0)
    return fail('수입량은 8단위씩 조절합니다.');
  const old = game.resources.deals.find(
    (d) => d.importerId === importerId && d.exporterId === exporterId && d.resourceType === resourceType,
  );
  const others = game.resources.deals.filter((d) => d !== old);
  const price = subjectTrade(importerId, exporterId, game.construction.army) ? 0 : units / 8;
  if (!units) return { state: { ...game.resources, deals: others }, ok: true };
  if (old && units < old.units)
    return {
      state: {
        ...game.resources,
        deals: game.resources.deals.map((d) =>
          d === old
            ? {
                ...d,
                units,
                paidCivilianIC: price * TRADE_PRICE.civilianFactories,
                paidCurrencyPerDay: price * TRADE_PRICE.currencyPerDay,
              }
            : d,
        ),
      },
      ok: true,
    };
  if (game.resources.nations[exporterId]?.stockpile[resourceType] === 0) return fail('수출국 자원 고갈');
  const route = tradeRoute(game, importerId, exporterId);
  if (!route.efficiency) return fail(route.reason || '수입로 차단');
  const committed = others
    .filter((d) => d.exporterId === exporterId && d.resourceType === resourceType)
    .reduce((sum, d) => sum + d.units, 0);
  if (units + committed > exportCapacity(exporterId, resourceType, game))
    return fail('수출 잔여량 부족');
  const paid = others
    .filter((d) => d.importerId === importerId)
    .reduce((sum, d) => sum + d.paidCivilianIC, 0);
  const available = game.construction.nations[importerId]?.buildingCounts.CIVILIAN_COMPLEX ?? 0;
  if (price && paid + price * TRADE_PRICE.civilianFactories > available) return fail('민간공장 부족');
  if (
    price &&
    game.resources.nations[importerId].treasury + currencyIncome(importerId, game) / 4 <
      (price * TRADE_PRICE.currencyPerDay) / 4
  )
    return fail('화폐 부족');
  if (route.routeType === 'SEA') {
    const shipping = others
      .filter(
        (d) =>
          d.importerId === importerId &&
          ((route) => route.routeType === 'SEA' && !route.reason)(
            tradeRoute(game, importerId, d.exporterId),
          ),
      )
      .reduce((sum, d) => sum + d.units / 8, 0);
    if (shipping + units / 8 > game.resources.nations[importerId].convoys) return fail('수송선 부족');
  }
  const deal = {
    id: old?.id ?? `trade-${game.resources.nextId}`,
    importerId,
    exporterId,
    resourceType,
    units,
    paidCivilianIC: price * TRADE_PRICE.civilianFactories,
    paidCurrencyPerDay: price * TRADE_PRICE.currencyPerDay,
    ...route,
  };
  return {
    state: {
      ...game.resources,
      nextId: game.resources.nextId + (old ? 0 : 1),
      deals: old ? game.resources.deals.map((d) => (d === old ? deal : d)) : [...others, deal],
    },
    ok: true,
  };
}
export function tradeCivilianIC(resources: ResourceState | undefined, nationId: string) {
  return (
    resources?.deals
      .filter((d) => d.importerId === nationId)
      .reduce((sum, d) => sum + d.paidCivilianIC, 0) ?? 0
  );
}
