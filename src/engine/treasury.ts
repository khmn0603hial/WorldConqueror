import { billCost, concessionActive } from './parliament.ts';
import type { ConstructionState } from '../types/construction';
import type { BillProposal } from '../types/politics';
import type { ProductionLine, ProductionState } from '../types/production';
export const fees = {
  construction: 10,
  constructionUpkeep: 0.00125,
  trade: 2.5,
  line: 5,
  assignment: 2.5,
  maintenance: 1 / 30,
  lobby: 300,
  legislation: 60,
  politicalAction: 300,
  fiscalPolicy: 300,
  crisisRelief: 200,
};
export type FeeType = keyof typeof fees;
export function priceMultiplier(state: ConstructionState, id: string) {
  return 1 + (state.economy?.[id]?.inflation ?? 0) / 100;
}
export function feeCost(state: ConstructionState, id: string, kind: FeeType, units = 1) {
  return fees[kind] * units * priceMultiplier(state, id);
}
export function billPrice(state: ConstructionState, id: string, bill: BillProposal) {
  return Math.min(300, billCost(bill) * priceMultiplier(state, id)) / 5;
}
export function chargeFee(state: ConstructionState, id: string, kind: FeeType, units: number) {
  const resources = state.resources,
    nation = resources?.nations[id];
  const amount = feeCost(state, id, kind, units);
  if (!resources || !nation || amount <= 0) return state;
  if (nation.treasury + 1e-9 < amount) return null;
  return {
    ...state,
    resources: {
      ...resources,
      nations: {
        ...resources.nations,
        [id]: {
          ...nation,
          treasury: Math.max(0, nation.treasury - amount),
          feeTotals: { ...nation.feeTotals, [kind]: (nation.feeTotals?.[kind] ?? 0) + amount },
        },
      },
    },
  };
}
export function productionFee(before: ProductionState, after: ProductionState, id: string) {
  const previous = new Map(before.lines.map((line) => [line.id, line]));
  let opened = 0,
    added = 0;
  for (const line of after.lines)
    if (line.nationId === id) {
      const old = previous.get(line.id);
      if (
        !old ||
        old.equipmentType !== line.equipmentType ||
        (old.modelLevel ?? 1) !== (line.modelLevel ?? 1)
      )
        opened++;
      const requested = line.requestedFactories ?? line.assignedFactories;
      const previouslyRequested = old?.requestedFactories ?? old?.assignedFactories ?? 0;
      added += Math.max(0, requested - previouslyRequested);
    }
  return { opened, added };
}
export function lineMaintenancePerDay(state: ConstructionState, line: ProductionLine) {
  const id = line.nationId;
  const surcharge = line.equipmentType !== 'CONVOY' && concessionActive(state, id, 'MILITARY_BUDGET');
  return line.assignedFactories * feeCost(state, id, 'maintenance') * (surcharge ? 1.05 : 1);
}
export function maintenancePerDay(state: ConstructionState, id: string) {
  return (
    state.production?.lines.reduce(
      (sum, line) => sum + (line.nationId === id ? lineMaintenancePerDay(state, line) : 0),
      0,
    ) ?? 0
  );
}

export function spentByAction(before: ConstructionState, after: ConstructionState, id: string | null) {
  if (!id) return 0;
  const fees = (state: ConstructionState) =>
    Object.values(state.resources?.nations[id]?.feeTotals ?? {}).reduce((sum, cost) => sum + cost, 0);
  return fees(after) - fees(before);
}
