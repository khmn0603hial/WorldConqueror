import type { FrontPlan, OperationBranch } from '../types/army';
import type { ConstructionState } from '../types/construction';

export function operations(plan: FrontPlan): OperationBranch[] {
  return [plan, ...(plan.branches ?? [])].filter((order) => order.route.length > 1);
}

export function appendOperation(plan: FrontPlan, branch: OperationBranch): FrontPlan {
  return plan.route.length
    ? { ...plan, branches: [...(plan.branches ?? []), branch] }
    : { ...plan, ...branch };
}

export function removeOperation(plan: FrontPlan, index: number): FrontPlan {
  const orders = operations(plan).filter((_, i) => i !== index);
  return {
    ...plan,
    route: orders[0]?.route ?? [],
    kind: orders[0]?.kind,
    objectives: orders[0]?.objectives,
    branches: orders.slice(1),
    running: orders.length > 0 && plan.running,
  };
}

export function assignFront(state: ConstructionState, groupId: number, selected: Set<number>) {
  const army = state.army;
  const group = army?.groups?.find((g) => g.id === groupId);
  if (!army || !group?.plan) return state;
  const corps = army.corps.map((u) =>
    u.nation === group.nation && selected.has(u.id)
      ? {
          ...u,
          group: groupId,
          ...(u.planOrder ? { target: undefined, march: undefined, planOrder: undefined } : {}),
        }
      : u,
  );
  const groups = army.groups?.filter((g) => corps.some((u) => u.group === g.id));
  return { ...state, army: { ...army, corps, groups } };
}
