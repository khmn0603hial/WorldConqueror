import type { ConstructionState } from '../types/construction';
import type { ProductionState } from '../types/production';
export const fees = { construction: 2, trade: 0.5, line: 1, assignment: 0.5, maintenance: 0.1 };
export type FeeType = keyof typeof fees;
export function chargeFee(state: ConstructionState, id: string, kind: FeeType, units: number) {
  const resources = state.resources,
    nation = resources?.nations[id];
  const amount = fees[kind] * units;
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
      if (!old || old.equipmentType !== line.equipmentType) opened++;
      added += Math.max(0, line.assignedFactories - (old?.assignedFactories ?? 0));
    }
  return { opened, added };
}
export function maintenancePerDay(state: ConstructionState, id: string) {
  return (
    (state.production?.lines.reduce(
      (sum, line) => sum + (line.nationId === id ? 1 + line.assignedFactories : 0),
      0,
    ) ?? 0) * fees.maintenance
  );
}
