import type { ConstructionState } from '../types/construction';

export function releaseAiDeployment(s: ConstructionState, player: string): ConstructionState {
  const army = s.army;
  if (!army?.groups) return s;
  const automatic = new Set(
    army.groups
      .filter(
        (g) => g.nation === player && g.deploymentControl !== 'player' && (g.plan || g.fallback?.length),
      )
      .map((g) => g.id),
  );
  if (!automatic.size) return s;
  return {
    ...s,
    army: {
      ...army,
      groups: army.groups.map((g) =>
        automatic.has(g.id)
          ? { ...g, plan: undefined, fallback: undefined, deploymentControl: undefined }
          : g,
      ),
      corps: army.corps.map((u) =>
        u.nation === player && u.group && automatic.has(u.group) && u.planOrder
          ? { ...u, planOrder: undefined, march: undefined, target: undefined }
          : u,
      ),
    },
  };
}
