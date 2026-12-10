import type { ConstructionContext, ConstructionState } from '../types/construction';
import { borderSections, frontage, invasionRoute } from './front-plans.ts';
import { warPreparations } from './war-justifications.ts';

export function planBotFronts(s: ConstructionState, c: ConstructionContext, player: string | null) {
  if (s.tick % 4 || !s.army || !s.resources) return s;
  const groups = [...(s.army.groups ?? [])];
  let corps = s.army.corps,
    serial = s.army.next,
    changed = false;
  const preparations = warPreparations(s);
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
      if (g.nation !== nation || g.fallback?.length || g.plan?.route.length || g.plan?.preparing)
        continue;
      borders ??= frontage(s, c, nation);
      const opponent = [...relations.atWarWith, ...(planned ?? [])].find((n) => borders!.get(n)?.length);
      if (!opponent) continue;
      const positions = new Set(corps.filter((u) => u.group === g.id).map((u) => u.location));
      const sections = borderSections(c, borders.get(opponent)!);
      const nearby = (ids: string[]) => ids.filter((id) => positions.has(id)).length;
      const front = sections.sort((a, b) => nearby(b) - nearby(a) || b.length - a.length)[0];
      if (!relations.atWarWith.includes(opponent)) {
        groups[i] = { ...g, plan: { opponent, front, route: [], running: false, preparing: true } };
        changed = true;
        continue;
      }
      const targets = new Set(
        front
          .flatMap((id) => c.profiles.get(id)?.neighborIds ?? [])
          .filter((id) => (s.army!.control[id] ?? c.profiles.get(id)?.ownerId) === opponent),
      );
      const priority = (id: string) => c.profiles.get(id)?.victoryPoints ?? 0;
      const goal = [...targets].sort((a, b) => priority(b) - priority(a))[0];
      if (!goal) continue;
      const route = invasionRoute(s, c, front, opponent, goal);
      groups[i] = {
        ...g,
        plan: {
          opponent,
          front,
          route,
          kind: units.some((u) => u.type === 'armor' || u.type === 'motor' || u.type === 'mechanized')
            ? 'advance'
            : 'offensive',
          running: true,
        },
      };
      changed = true;
    }
  }
  return changed ? { ...s, army: { ...s.army, corps, groups, next: serial } } : s;
}
