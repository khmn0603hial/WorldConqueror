import type { ConstructionContext, ConstructionState } from '../types/construction';
import { borderSections, frontage } from './front-plans.ts';
import { warPreparations } from './war-justifications.ts';
import { depthDefense, frontHolder, frontPosture, strategicAdvance } from './bot-front-strategy.ts';
import { sameFaction } from './factions.ts';
import type { Corps, FrontPlan } from '../types/army';

export function planBotFronts(s: ConstructionState, c: ConstructionContext, player: string | null) {
  if (s.tick % 4 || !s.army || !s.resources) return s;
  const groups = [...(s.army.groups ?? [])];
  let corps = s.army.corps,
    serial = s.army.next,
    changed = false;
  const preparations = warPreparations(s);
  const halt = new Set<number>();
  const stationed = new Map<string, Corps[]>();
  for (const unit of corps) {
    const units = stationed.get(unit.location) ?? [];
    units.push(unit);
    stationed.set(unit.location, units);
  }
  for (const [nation, relations] of Object.entries(s.resources.nations)) {
    if (nation === player) continue;
    const planned = preparations.get(nation);
    for (const [i, group] of groups.entries()) {
      if (group.nation !== nation || !group.plan?.preparing) continue;
      if (planned?.has(group.plan.opponent) && !relations.atWarWith.includes(group.plan.opponent))
        continue;
      groups[i] = { ...group, plan: undefined };
      if (!relations.atWarWith.includes(group.plan.opponent))
        corps = corps.map((unit) =>
          unit.group === group.id && unit.planOrder
            ? { ...unit, planOrder: undefined, march: undefined, target: undefined }
            : unit,
        );
      changed = true;
    }
    if (!relations.atWarWith.length && !planned?.size) continue;
    const units = corps.filter((u) => u.nation === nation);
    if (!units.length) continue;
    let borders: ReturnType<typeof frontage> | undefined;
    const free = units.filter((u) => !u.group);
    if (free.length) {
      const id = serial++;
      groups.push({ id, nation });
      corps = corps.map((u) => (u.nation === nation && !u.group ? { ...u, group: id } : u));
      changed = true;
    }
    for (const [i, g] of groups.entries()) {
      if (g.nation !== nation || g.fallback?.length || g.plan?.preparing) continue;
      borders ??= frontage(s, c, nation);
      const existing = g.plan?.opponent;
      const opponent =
        existing && borders.get(existing)?.length && relations.atWarWith.includes(existing)
          ? existing
          : [...relations.atWarWith, ...(planned ?? [])].find((n) => borders!.get(n)?.length);
      if (!opponent) continue;
      const assigned = corps.filter((u) => u.group === g.id);
      const positions = new Set([...assigned.map((u) => u.location), ...(g.plan?.front ?? [])]);
      const sections = borderSections(c, borders.get(opponent)!);
      const nearby = (ids: string[]) => ids.filter((id) => positions.has(id)).length;
      const front = sections.sort((a, b) => nearby(b) - nearby(a) || b.length - a.length)[0];
      if (!relations.atWarWith.includes(opponent)) {
        groups[i] = { ...g, plan: { opponent, front, route: [], running: false, preparing: true } };
        changed = true;
        continue;
      }
      const adjacent = new Set(front.flatMap((id) => c.profiles.get(id)?.neighborIds ?? []));
      const danger = [...adjacent]
        .filter((id) => frontHolder(s, c, id) === opponent)
        .flatMap((id) => stationed.get(id) ?? [])
        .filter((unit) => unit.nation === opponent || sameFaction(s, opponent, unit.nation));
      const ready = assigned.filter((u) => adjacent.has(u.location) || front.includes(u.location));
      const posture = frontPosture(ready.length ? ready : assigned, danger);
      const plan: FrontPlan = { opponent, front, route: [], running: false };
      if (posture === 'offensive') {
        plan.route = strategicAdvance(s, c, front, opponent);
        plan.kind = 'offensive';
        plan.running = plan.route.length > 1;
      } else {
        plan.defense = posture;
        if (posture === 'depth') {
          const friendly = (id?: string) => id === nation || (!!id && sameFaction(s, nation, id));
          plan.depthLine = depthDefense(s, c, front, friendly, assigned.length);
        }
      }
      if (JSON.stringify(g.plan) === JSON.stringify(plan)) continue;
      if (g.plan?.running && !plan.running) halt.add(g.id);
      groups[i] = { ...g, plan };
      changed = true;
    }
  }
  if (halt.size)
    corps = corps.map((unit) =>
      unit.group && halt.has(unit.group) && unit.planOrder
        ? { ...unit, march: undefined, target: undefined, planOrder: undefined }
        : unit,
    );
  return changed ? { ...s, army: { ...s.army, corps, groups, next: serial } } : s;
}
