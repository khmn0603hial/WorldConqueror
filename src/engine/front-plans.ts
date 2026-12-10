import { operationTarget } from './operation-stance.ts';
import { deployFallback } from './fallback-line.ts';
import type { FrontPlan } from '../types/army';
import { subjectParent } from '../data/subjects.ts';
import type { ConstructionContext, ConstructionState } from '../types/construction';
import { issueMovementOrders, type MoveOrder } from './manual-movement.ts';
import { supplyField } from './supply.ts';
import { operations } from './operation-branches.ts';
import { sameFaction } from './factions.ts';
import { defensiveTerrain } from './bot-front-strategy.ts';

function friendlyFront(s: ConstructionState, nation: string, holder?: string) {
  return (
    holder === nation ||
    (!!holder && (subjectParent(holder, s.army) === nation || sameFaction(s, nation, holder)))
  );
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
export function borderSections(c: ConstructionContext, ids: string[]) {
  const remaining = new Set(ids);
  const sections: string[][] = [];
  for (const start of ids) {
    if (!remaining.delete(start)) continue;
    const section = [start];
    for (let i = 0; i < section.length; i++)
      for (const adjacent of c.profiles.get(section[i])?.neighborIds ?? [])
        if (remaining.delete(adjacent)) section.push(adjacent);
    sections.push(section);
  }
  return sections;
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
  const holder = (id: string) =>
    s.army!.control[id] ?? s.army!.annexed?.[id] ?? c.profiles.get(id)?.ownerId;
  const finished = new Set<number>();
  const assigned = new Map<string, Set<string>>();
  let changed = false;
  const groups = s.army.groups.map((g) => {
    const p = g.plan;
    if (!p) return g;
    const candidates = new Set(p.front);
    for (const id of p.front)
      for (const adj of c.profiles.get(id)?.neighborIds ?? [])
        if (friendlyFront(s, g.nation, holder(adj)) || !friendlyFront(s, g.nation, holder(id)))
          candidates.add(adj);
    const claimed =
      g.deploymentControl === 'ai' ? (assigned.get(g.nation) ?? new Set<string>()) : undefined;
    const front = [...candidates].filter(
      (id) =>
        !claimed?.has(id) &&
        friendlyFront(s, g.nation, holder(id)) &&
        c.profiles.get(id)?.neighborIds.some((adj) => holder(adj) === p.opponent),
    );
    if (claimed) {
      for (const id of front) claimed.add(id);
      assigned.set(g.nation, claimed);
    }
    const original = operations(p);
    const remaining = original.flatMap((branch) => {
      let endpoint = branch.route.length - 1;
      while (endpoint >= 0 && holder(branch.route[endpoint]) !== p.opponent) endpoint--;
      const objectives = branch.objectives?.filter((id) => holder(id) === p.opponent);
      if (endpoint < 0) {
        const goal = objectives?.at(-1);
        const route = goal ? invasionRoute(s, c, front, p.opponent, goal) : [];
        return route.length > 1 ? [{ ...branch, route, objectives }] : [];
      }
      return endpoint === branch.route.length - 1 && objectives?.length === branch.objectives?.length
        ? [branch]
        : [{ ...branch, route: branch.route.slice(0, endpoint + 1), objectives }];
    });
    const done =
      remaining.length !== original.length || remaining.some((branch, i) => branch !== original[i]);
    if (!done && front.length === p.front.length && front.every((id, i) => id === p.front[i])) return g;
    if (done || !front.length) finished.add(g.id);
    changed = true;
    return {
      ...g,
      plan: front.length
        ? {
            ...p,
            front,
            ...(done
              ? {
                  route: remaining[0]?.route ?? [],
                  kind: remaining[0]?.kind,
                  objectives: remaining[0]?.objectives,
                  branches: remaining.slice(1),
                  running: (remaining.length > 0 || p.stance === 'aggressive') && p.running,
                }
              : {}),
          }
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
  const moves = new Map<number, MoveOrder>();
  const defenders = new Map<string, NonNullable<ConstructionState['army']>['corps']>();
  const byGroup = new Map<number, NonNullable<ConstructionState['army']>['corps']>();
  for (const unit of s.army?.corps ?? []) {
    const stationed = defenders.get(unit.location) ?? [];
    stationed.push(unit);
    defenders.set(unit.location, stationed);
    if (!unit.group) continue;
    const grouped = byGroup.get(unit.group) ?? [];
    grouped.push(unit);
    byGroup.set(unit.group, grouped);
  }
  for (const group of s.army?.groups ?? []) {
    if (group.fallback?.length) {
      next = deployFallback(next, c, group.id, group.nation, group.fallback);
      continue;
    }
    const plan = group.plan;
    if (!plan?.front.length) continue;
    const holder = (id: string) =>
      s.army?.control[id] ?? s.army?.annexed?.[id] ?? c.profiles.get(id)?.ownerId;
    const fallback = plan.depthLine?.filter((id) => friendlyFront(s, group.nation, holder(id)));
    const sites = (fallback?.length ? fallback : plan.front).filter((id) =>
      friendlyFront(s, group.nation, holder(id)),
    );
    if (!sites.length) continue;
    const supply = supplyField(s, c);
    sites.sort((a, b) => (supply.get(b) ?? 0) - (supply.get(a) ?? 0));
    const exposed = new Set(
      sites
        .flatMap((id) => c.profiles.get(id)?.neighborIds ?? [])
        .filter((id) =>
          plan.depthLine?.length ? plan.front.includes(id) : holder(id) === plan.opponent,
        ),
    );
    const weak = plan.defense ? sites.filter((id) => defensiveTerrain(c, id, exposed) === 0) : [];
    const slots = [...sites, ...weak];
    const units = (byGroup.get(group.id) ?? []).sort(
      (a, b) => (b.formation?.line.length ?? 1) - (a.formation?.line.length ?? 1),
    );
    const attack = plan.running && s.resources?.nations[group.nation]?.atWarWith.includes(plan.opponent);
    const branches = operations(plan);
    const orders = branches.map((branch) => {
      const axis = [...new Set([...branch.route, ...(branch.objectives ?? [])])].filter(
        (id) => holder(id) === plan.opponent,
      );
      if (branch.kind !== 'offensive') return axis;
      const flank = new Set<string>();
      for (const id of branch.route)
        for (const adj of c.profiles.get(id)?.neighborIds ?? [])
          if (holder(adj) === plan.opponent && !axis.includes(adj)) flank.add(adj);
      return [...new Set([axis[0], ...flank, ...axis].filter(Boolean))];
    });
    for (const [i, u] of units.entries()) {
      const branch = i % (orders.length || 1);
      const objectives = orders[branch] ?? [];
      if (u.retreat?.tick === s.tick) continue;
      if (u.target || u.march) {
        const destination = u.march?.stops?.at(-1) ?? u.march?.path.at(-1) ?? u.target!;
        if (
          !u.planOrder ||
          (attack
            ? plan.stance || objectives.includes(destination)
            : !plan.defense || slots.includes(destination))
        )
          continue;
      }
      const preferred = attack
        ? objectives[
            branches[branch]?.kind === 'offensive'
              ? Math.floor(i / orders.length) % objectives.length
              : 0
          ]
        : slots[i % slots.length];
      const goal = attack
        ? operationTarget(
            s,
            c,
            u,
            plan.opponent,
            plan.stance,
            objectives,
            preferred,
            defenders,
            slots[i % slots.length],
          )
        : preferred;
      if (goal && u.location !== goal)
        moves.set(u.id, {
          goal,
          source: attack ? 'plan' : 'fallback',
        });
    }
  }
  return issueMovementOrders(next, c, moves);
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
    g.id === id
      ? {
          ...g,
          ...('plan' in patch ? { fallback: undefined, deploymentControl: 'player' as const } : {}),
          ...patch,
        }
      : g,
  );
  return { ...s, army: { ...s.army, corps, groups } };
}
