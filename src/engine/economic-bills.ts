import type { ConstructionState } from '../types/construction';
import type { Bill } from '../types/politics';
import { initialEconomy, setEconomyLaw } from './economy.ts';

export function applyEconomicBill(s: ConstructionState, id: string, bill: Bill) {
  if (bill.category === 'economy') return setEconomyLaw(s, id, bill.law);
  if (bill.category === 'tax') {
    const economy = s.economy?.[id] ?? initialEconomy(id);
    return { ...s, economy: { ...s.economy, [id]: { ...economy, taxLevel: bill.law } } };
  }
  if (bill.category !== 'trade' || !s.resources?.nations[id]) return s;
  const nations = s.resources.nations;
  return {
    ...s,
    resources: {
      ...s.resources,
      nations: {
        ...nations,
        [id]: { ...nations[id], law: bill.law },
      },
    },
  };
}
