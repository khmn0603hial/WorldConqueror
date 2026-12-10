import type { Army, Corps } from '../types/army';
import type { ConstructionContext, ConstructionState } from '../types/construction';
import { subjectTrade } from '../data/subjects.ts';
import { sameFaction } from './factions.ts';

type Group = NonNullable<Army['groups']>[number];
export const alliedDeploymentShare = (nation: string) => (nation === 'USA' ? 0.8 : 0.2);

export function deploymentZone(
  s: ConstructionState,
  c: ConstructionContext,
  nation: string,
  id: string,
) {
  const profile = c.profiles.get(id);
  const owner = s.army?.annexed?.[id] ?? profile?.ownerId;
  if (
    owner === nation &&
    (profile?.homeland ||
      profile?.coreCountryIds?.includes(nation) ||
      s.army?.focusCores?.[id] === nation)
  )
    return 'home';
  if (
    owner &&
    owner !== nation &&
    (sameFaction(s, nation, owner) || subjectTrade(nation, owner, s.army))
  )
    return 'allied';
  return 'other';
}
export type DeploymentZone = ReturnType<typeof deploymentZone>;

export function balanceFrontGroups(
  groups: Group[],
  corps: Corps[],
  nation: string,
  isAllied: (id: string) => boolean,
  alliedTarget: number,
  next: number,
) {
  const members = new Map<number, Corps[]>();
  for (const u of corps) {
    if (!u.group || u.nation !== nation) continue;
    const list = members.get(u.group) ?? [];
    list.push(u);
    members.set(u.group, list);
  }
  const eligible = groups
    .filter((g) => g.nation === nation && !g.fallback?.length && !g.plan?.preparing && members.has(g.id))
    .sort((a, b) => Number(!!b.plan?.front.some(isAllied)) - Number(!!a.plan?.front.some(isAllied)));
  const zones = new Map<number, DeploymentZone>();
  const reassigned = new Map<number, number>();
  let remaining = alliedTarget;
  for (const g of eligible) {
    const units = members.get(g.id)!;
    if (remaining <= 0) {
      zones.set(g.id, 'home');
    } else if (remaining >= units.length) {
      zones.set(g.id, 'allied');
      remaining -= units.length;
    } else {
      const allied = units
        .slice()
        .sort((a, b) => Number(isAllied(b.location)) - Number(isAllied(a.location)));
      const retainAllied = !!g.plan?.front.some(isAllied);
      const split = retainAllied ? allied.slice(remaining) : allied.slice(0, remaining);
      zones.set(g.id, retainAllied ? 'allied' : 'home');
      zones.set(next, retainAllied ? 'home' : 'allied');
      groups.push({ id: next, nation });
      for (const u of split) reassigned.set(u.id, next);
      next++;
      remaining = 0;
    }
  }
  return {
    zones,
    next,
    corps: reassigned.size
      ? corps.map((u) => {
          const id = reassigned.get(u.id);
          return id === undefined
            ? u
            : {
                ...u,
                group: id,
                ...(u.planOrder ? { planOrder: undefined, target: undefined, march: undefined } : {}),
              };
        })
      : corps,
  };
}
