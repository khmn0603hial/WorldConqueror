import type { ResourceGameState, ResourceNation, TradeDeal } from '../types/resources';
import { TAX_POLICIES } from './tax-policy.ts';

export function currencyIncome(nationId: string, game: ResourceGameState) {
  const { nations, economy } = game.construction;
  return (
    (nations[nationId]?.buildingCounts.CIVILIAN_COMPLEX ?? 0) *
    0.05 *
    TAX_POLICIES[economy?.[nationId]?.taxLevel ?? 'STANDARD'].income
  );
}

export function settleTradeCurrency(
  game: ResourceGameState,
  nation: ResourceNation,
  id: string,
  deals: readonly TradeDeal[],
) {
  let imports = 0,
    exports = 0;
  for (const deal of deals) {
    const payment = (deal.paidCurrencyPerDay * deal.efficiency) / 4;
    if (deal.importerId === id) imports += payment;
    if (deal.exporterId === id) exports += payment;
  }
  return {
    treasury: Math.max(
      0,
      Math.min(1e9, nation.treasury + currencyIncome(id, game) / 4 + exports - imports),
    ),
    ...(imports ? { importPayments: (nation.importPayments ?? 0) + imports } : {}),
  };
}
