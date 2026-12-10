import type { ConstructionContext, ConstructionState } from '../types/construction';
import { warPreparations } from './war-justifications.ts';
import { depthDefense, frontHolder, frontPosture, strategicAdvance } from './bot-front-strategy.ts';
import { sameFaction } from './factions.ts';
import type { Corps, FrontPlan } from '../types/army';
import { desiredDefensePosts, matchDefensePosts } from './bot-defense-layout.ts';
import { cityLoss } from './peace.ts';

export function planBotFronts(
  s: ConstructionState,
  c: ConstructionContext,
  player: string | null,
  onlyNation?: string,
  force = false,
): ConstructionState {
  if ((!force && s.tick % 4) || !s.army || !s.resources) return s;
  const oldGroups = s.army.groups ?? [];
  const groups = oldGroups.filter((g) => g.nation === player || (onlyNation && g.nation !== onlyNation));
  const retained = new Set(groups.map((g) => g.id));
  const wars = warPreparations(s, c);
  const assignments = new Map<number, { id: number; clear: boolean }>();
  const stationed = new Map<string, Corps[]>();
  const byNation = new Map<string, Corps[]>();
  for (const u of s.army.corps) {
    const here = stationed.get(u.location) ?? [];
    here.push(u);
    stationed.set(u.location, here);
    if (
      u.nation === player ||
      (onlyNation && u.nation !== onlyNation) ||
      (u.group && retained.has(u.group))
    )
      continue;
    const units = byNation.get(u.nation) ?? [];
    units.push(u);
    byNation.set(u.nation, units);
  }
  let serial = s.army.next;
  const ports = Object.values(s.provinces)
    .filter((p) => p.works.NAVAL_PORT > 0)
    .map((p) => p.id);
  for (const nation of Object.keys(s.resources.nations)) {
    const units = byNation.get(nation);
    if (!units?.length) continue;
    const opponents = s.resources.nations[nation]?.atWarWith ?? [];
    const posts = desiredDefensePosts(s, c, nation, units.length, opponents, wars.get(nation), ports);
    let canDefendInDepth: boolean | undefined;
    const assigned = matchDefensePosts(
      c,
      nation,
      units,
      oldGroups.filter((g) => g.nation === nation && !retained.has(g.id)),
      posts,
      serial,
      (post, troops) => {
        const { front, opponent } = post;
        if (!opponent) return undefined;
        const plan: FrontPlan = { opponent, front, route: [], running: false };
        if (!opponents.includes(opponent)) return { ...plan, preparing: true };
        const adjacent = new Set(front.flatMap((id) => c.profiles.get(id)?.neighborIds ?? []));
        const danger = [...adjacent]
          .filter((id) => frontHolder(s, c, id) === opponent)
          .flatMap((id) => stationed.get(id) ?? [])
          .filter((u) => u.nation === opponent || sameFaction(s, opponent, u.nation));
        const ready = troops.filter((u) => adjacent.has(u.location) || front.includes(u.location));
        const posture = frontPosture(ready.length ? ready : troops, danger);
        if (posture === 'offensive') {
          plan.route = strategicAdvance(s, c, front, opponent);
          plan.kind = 'offensive';
          plan.running = plan.route.length > 1;
        } else {
          if (posture === 'depth') {
            canDefendInDepth ??= cityLoss(s, c, nation).percent >= 20;
            if (canDefendInDepth) {
              const friendly = (id?: string) => id === nation || (!!id && sameFaction(s, nation, id));
              plan.depthLine = depthDefense(s, c, front, friendly, troops.length);
            }
          }
          plan.defense = plan.depthLine?.length ? 'depth' : 'hold';
        }
        return plan;
      },
    );
    groups.push(...assigned.groups);
    for (const [id, assignment] of assigned.assignments) assignments.set(id, assignment);
    serial = assigned.next;
  }
  const surviving = new Set(groups.map((g) => g.id));
  const corps = s.army.corps.map((u) => {
    const assignment = assignments.get(u.id);
    const id = assignment?.id ?? (u.group && surviving.has(u.group) ? u.group : undefined);
    if (id === u.group && !assignment?.clear) return u;
    return {
      ...u,
      group: id,
      ...(u.planOrder ? { planOrder: undefined, target: undefined, march: undefined } : {}),
    };
  });
  if (
    corps.every((u, i) => u === s.army!.corps[i]) &&
    JSON.stringify(groups) === JSON.stringify(oldGroups)
  )
    return s;
  return { ...s, army: { ...s.army, corps, groups, next: serial } };
}
