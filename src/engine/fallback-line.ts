import type { ConstructionContext, ConstructionState } from '../types/construction';
import { manualOrder } from './manual-movement.ts';

export function fallbackSite(s: ConstructionState, c: ConstructionContext, n: string, id: string) {
  const owner = s.army?.annexed?.[id] ?? c.profiles.get(id)?.ownerId;
  return owner === n && (s.army?.control[id] ?? owner) === n;
}
export function assignFallback(
  s: ConstructionState,
  c: ConstructionContext,
  groupId: number,
  line: string[],
): ConstructionState {
  const army = s.army,
    group = army?.groups?.find((g) => g.id === groupId);
  if (
    !army ||
    !group ||
    line.length === 1 ||
    new Set(line).size !== line.length ||
    !line.every(
      (id, i) =>
        fallbackSite(s, c, group.nation, id) &&
        (!i || c.profiles.get(line[i - 1])?.neighborIds.includes(id)),
    )
  )
    return s;
  return {
    ...s,
    army: {
      ...army,
      groups: army.groups!.map((g) =>
        g === group
          ? {
              ...g,
              plan: undefined,
              fallback: line.length ? [...line] : undefined,
              deploymentControl: 'player',
            }
          : g,
      ),
      corps: army.corps.map((u) =>
        u.group === groupId && u.planOrder
          ? { ...u, planOrder: undefined, march: undefined, target: undefined }
          : u,
      ),
    },
  };
}
export function deployFallback(
  s: ConstructionState,
  c: ConstructionContext,
  groupId: number,
  nation: string,
  line: string[],
) {
  const sites = line.filter((id) => fallbackSite(s, c, nation, id));
  let next = s;
  const units = s.army!.corps.filter((u) => u.group === groupId && u.nation === nation);
  for (const [i, u] of units.entries()) {
    const destination = sites[i % sites.length];
    if (u.retreat?.tick === s.tick || (!u.planOrder && (u.target || u.march))) continue;
    if (
      u.planOrder &&
      u.march &&
      (u.march.path.at(-1) !== destination ||
        u.march.path.some((id) => {
          const owner = s.army!.control[id] ?? c.profiles.get(id)?.ownerId;
          return (
            !owner || (owner !== nation && !s.resources?.nations[nation]?.transitAllies.includes(owner))
          );
        }))
    ) {
      next = {
        ...next,
        army: {
          ...next.army!,
          corps: next.army!.corps.map((v) =>
            v.id === u.id ? { ...v, march: undefined, target: undefined, planOrder: undefined } : v,
          ),
        },
      };
    } else if (u.march || u.target) continue;
    if (destination && u.location !== destination)
      next = manualOrder(next, c, nation, new Set([u.id]), destination, false, 'fallback');
  }
  return next;
}
