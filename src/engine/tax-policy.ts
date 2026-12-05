import type { ConstructionState } from '../types/construction';
import type { TaxLevel } from '../types/economy';

export const TAX_POLICIES = {
  LOW: { name: '감세', income: 0.6, unrest: -8, unemployment: -0.02 },
  STANDARD: { name: '표준 세율', income: 1, unrest: 0, unemployment: 0 },
  HIGH: { name: '증세', income: 3, unrest: 20, unemployment: 0.035 },
};

export function taxPreferences(state: ConstructionState, id: string, level: TaxLevel) {
  if (level !== 'HIGH') return [];
  const nation = state.resources?.nations[id];
  const economy = state.economy?.[id];
  if (!nation) return [];
  const warningBalance = 1200 + (economy?.inflation ?? 0) * 4;
  if (nation.treasury >= warningBalance) return [];
  const runway = Math.max(0, 1 - nation.treasury / warningBalance);
  const food = Math.max(0, 1 - nation.stockpile.RATIONS / 100);
  const fiscalStress = Math.min(1, (economy?.inflation ?? 0) / 100);
  const unemployment = Math.min(1, (state.nations[id]?.unemployment ?? 0) / 100);
  const publicNeed = Math.min(1, runway * 0.8 + food * 0.12 + fiscalStress * 0.1 + unemployment * 0.08);
  const seed = Array.from(id).reduce(
    (value, char) => value * 31 + char.charCodeAt(0),
    Math.floor(state.tick / 28),
  );
  return [0, 1, 2, 3].filter((party) => {
    const roll = ((Math.imul(seed + party * 104729, 1664525) + 1013904223) >>> 0) / 2 ** 32;
    return roll < publicNeed * [0.92, 0.82, 0.62, 0.76][party];
  });
}
