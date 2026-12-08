import type { ConstructionContext, ConstructionState } from '../types/construction';
import { manualOrder } from './manual-movement.ts';
import { supplyField } from './supply.ts';
import { isSupplyHub } from './railway.ts';

export function frontage(s: ConstructionState, c: ConstructionContext, n: string) {
  const borders = new Map<string, string[]>();
  const holder = (id: string) => s.army?.control[id] ?? c.profiles.get(id)?.ownerId;
  for (const p of c.profiles.values()) {
    if (holder(p.id) !== n) continue;
    for (const other of new Set(p.neighborIds.map(holder))) {
      if (!other || other === n) continue;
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
export function advanceFrontPlans(s: ConstructionState, c: ConstructionContext) {
  let next = s;
  for (const group of s.army?.groups ?? []) {
    const plan = group.plan;
    if (!plan?.front.length) continue;
    const holder = (id: string) => s.army?.control[id] ?? c.profiles.get(id)?.ownerId;
    const sites = plan.front.filter((id) => holder(id) === group.nation);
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
      if (u.target || u.march || u.retreat?.tick === s.tick) continue;
      const goal = attack
        ? objectives[plan.kind === 'offensive' ? i % objectives.length : 0]
        : sites[i % sites.length];
      if (goal && u.location !== goal)
        next = manualOrder(next, c, group.nation, new Set([u.id]), goal, false);
    }
  }
  return next;
}
