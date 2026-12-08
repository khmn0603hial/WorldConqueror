import { deployFallback } from './fallback-line.ts';
import type { FrontPlan } from '../types/army';
import { subjectParent } from '../data/subjects.ts';
import type { ConstructionContext, ConstructionState } from '../types/construction';
import { manualOrder } from './manual-movement.ts';
import { supplyField } from './supply.ts';
import { isSupplyHub } from './railway.ts';

function friendlyFront(s: ConstructionState, nation: string, holder?: string) {
  return holder === nation || (!!holder && subjectParent(holder, s.army) === nation);
}
export function frontage(s: ConstructionState, c: ConstructionContext, n: string) {
  const borders = new Map<string, string[]>();
  const holder = (id: string) => s.army?.control[id] ?? c.profiles.get(id)?.ownerId;
  for (const p of c.profiles.values()) {
    if (!friendlyFront(s, n, holder(p.id))) continue;
    for (const other of new Set(p.neighborIds.map(holder))) {
      if (!other || friendlyFront(s, n, other) || subjectParent(n, s.army) === other) continue;
      const ids = borders.get(other) ?? [];
      ids.push(p.id);
      borders.set(other, ids);
    }
  }
  return borders;
}
export function invasionRoute(
  s: ConstructionState,
  c: ConstructionContext,
  front: string[],
  opponent: string,
  goal: string,
) {
  const previous = new Map<string, string>();
  const queue = [...front];
  for (const id of front) previous.set(id, '');
  for (let i = 0; i < queue.length; i++) {
    const here = queue[i];
    if (here === goal) {
      const path = [here];
      while (previous.get(path[0])) path.unshift(previous.get(path[0])!);
      return path;
    }
    for (const id of c.profiles.get(here)?.neighborIds ?? []) {
      if (previous.has(id) || (s.army?.control[id] ?? c.profiles.get(id)?.ownerId) !== opponent)
        continue;
      previous.set(id, here);
      queue.push(id);
    }
  }
  return [];
}
export function refreshFronts(s: ConstructionState, c: ConstructionContext) {
  if (!s.army?.groups?.some((g) => g.plan)) return s;
  const holder = (id: string) => s.army!.control[id] ?? c.profiles.get(id)?.ownerId;
  const finished = new Set<number>();
  let changed = false;
  const groups = s.army.groups.map((g) => {
    const p = g.plan;
    if (!p) return g;
    const candidates = new Set(p.front);
    for (const id of p.front)
      for (const adj of c.profiles.get(id)?.neighborIds ?? [])
        if (friendlyFront(s, g.nation, s.army!.control[adj]) || !friendlyFront(s, g.nation, holder(id)))
          candidates.add(adj);
    const front = [...candidates].filter(
      (id) =>
        friendlyFront(s, g.nation, holder(id)) &&
        c.profiles.get(id)?.neighborIds.some((adj) => holder(adj) === p.opponent),
    );
    const goal = p.route.at(-1);
    const done = goal && holder(goal) !== p.opponent;
    if (!done && front.length === p.front.length && front.every((id, i) => id === p.front[i])) return g;
    if (done || !front.length) finished.add(g.id);
    changed = true;
    return {
      ...g,
      plan: front.length
        ? { ...p, front, ...(done ? { route: [], kind: undefined, running: false } : {}) }
        : undefined,
    };
  });
  return changed
    ? {
        ...s,
        army: {
          ...s.army,
          groups,
          corps: s.army.corps.map((u) =>
            u.planOrder && u.group && finished.has(u.group)
              ? { ...u, march: undefined, target: undefined, planOrder: undefined }
              : u,
          ),
        },
      }
    : s;
}
export function advanceFrontPlans(s: ConstructionState, c: ConstructionContext) {
  let next = s;
  for (const group of s.army?.groups ?? []) {
    if (group.fallback?.length) {
      next = deployFallback(next, c, group.id, group.nation, group.fallback);
      continue;
    }
    const plan = group.plan;
    if (!plan?.front.length) continue;
    const holder = (id: string) => s.army?.control[id] ?? c.profiles.get(id)?.ownerId;
    const sites = plan.front.filter((id) => friendlyFront(s, group.nation, holder(id)));
    if (!sites.length) continue;
    const supply = supplyField(s, c);
    sites.sort((a, b) => (supply.get(b) ?? 0) - (supply.get(a) ?? 0));
    const units = s
      .army!.corps.filter((u) => u.group === group.id)
      .sort((a, b) => (b.formation?.line.length ?? 1) - (a.formation?.line.length ?? 1));
    const attack = plan.running && s.resources?.nations[group.nation]?.atWarWith.includes(plan.opponent);
    const objectives = plan.route.filter((id) => holder(id) === plan.opponent);
    if (attack && plan.kind === 'offensive') {
      const targets = new Set(objectives);
      for (const id of plan.route)
        for (const adj of c.profiles.get(id)?.neighborIds ?? []) {
          const p = c.profiles.get(adj);
          if (
            p &&
            holder(adj) === plan.opponent &&
            (p.victoryPoints ||
              isSupplyHub(s, p) ||
              Object.values(s.supply?.rails ?? {}).some((r) => r.a === adj || r.b === adj))
          )
            targets.add(adj);
        }
      objectives.splice(0, objectives.length, ...targets);
    }
    for (const [i, u] of units.entries()) {
      if (u.retreat?.tick === s.tick) continue;
      if (u.target || u.march) {
        const destination = u.march?.path.at(-1) ?? u.target!;
        if (!u.planOrder || !attack || objectives.includes(destination)) continue;
      }
      const goal = attack
        ? objectives[plan.kind === 'offensive' ? i % objectives.length : 0]
        : sites[i % sites.length];
      if (goal && u.location !== goal)
        next = manualOrder(next, c, group.nation, new Set([u.id]), goal, false, 'plan');
    }
  }
  return next;
}

export function editCorpsPlan(
  s: ConstructionState,
  id: number,
  patch: { name?: string; plan?: FrontPlan },
) {
  if (!s.army) return s;
  const corps =
    'plan' in patch
      ? s.army.corps.map((u) =>
          u.group === id && u.planOrder
            ? { ...u, target: undefined, march: undefined, planOrder: undefined }
            : u,
        )
      : s.army.corps;
  const groups = s.army.groups?.map((g) =>
    g.id === id ? { ...g, ...('plan' in patch ? { fallback: undefined } : {}), ...patch } : g,
  );
  return { ...s, army: { ...s.army, corps, groups } };
}
