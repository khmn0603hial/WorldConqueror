import { alliedDeploymentShare, balanceFrontGroups, deploymentZone } from './bot-front-deployment.ts';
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
    const borders = frontage(s, c, nation);
    const free = units.filter((u) => !u.group);
    if (free.length) {
      const id = serial++;
      groups.push({ id, nation });
      corps = corps.map((u) => (u.nation === nation && !u.group ? { ...u, group: id } : u));
      changed = true;
    }
    const opponents = [...new Set([...relations.atWarWith, ...(planned ?? [])])];
    const allied = (id: string) => deploymentZone(s, c, nation, id) === 'allied';
    const options = opponents.flatMap((opponent) => {
      const zones = new Map<string, string[]>();
      for (const id of borders.get(opponent) ?? []) {
        const zone = deploymentZone(s, c, nation, id);
        const sites = zones.get(zone) ?? [];
        sites.push(id);
        zones.set(zone, sites);
      }
      return [...zones].flatMap(([zone, ids]) =>
        borderSections(c, ids).map((front) => ({ opponent, zone, front })),
      );
    });
    if (!options.length) continue;
    if (options.some((o) => o.zone === 'allied') && !options.some((o) => o.zone === 'home')) {
      for (const [opponent, ids] of borders) {
        const homeland = ids.filter((id) => deploymentZone(s, c, nation, id) === 'home');
        for (const front of borderSections(c, homeland)) options.push({ opponent, zone: 'home', front });
      }
    }
    const hasHome = options.some((o) => o.zone === 'home');
    const hasAllied = options.some((o) => o.zone === 'allied');
    const reserveIds = new Set(
      groups.filter((g) => g.fallback?.length || g.plan?.preparing).map((g) => g.id),
    );
    const deployable = units.filter((u) => !u.group || !reserveIds.has(u.group)).length;
    const balanced =
      hasHome && hasAllied
        ? balanceFrontGroups(
            groups,
            corps,
            nation,
            allied,
            Math.round(deployable * alliedDeploymentShare(nation)),
            serial,
          )
        : undefined;
    if (balanced) {
      changed ||= balanced.corps !== corps;
      corps = balanced.corps;
      serial = balanced.next;
    }
    for (const [i, g] of groups.entries()) {
      if (g.nation !== nation || g.fallback?.length || g.plan?.preparing) continue;
      const assigned = corps.filter((u) => u.group === g.id);
      if (!assigned.length) continue;
      const zone = balanced?.zones.get(g.id) ?? (hasHome ? 'home' : hasAllied ? 'allied' : 'other');
      const positions = new Set([...assigned.map((u) => u.location), ...(g.plan?.front ?? [])]);
      const nearby = (ids: string[]) => ids.filter((id) => positions.has(id)).length;
      const candidates = options.filter((o) => o.zone === zone);
      const { opponent, front } = (candidates.length ? candidates : options).sort(
        (a, b) =>
          Number(relations.atWarWith.includes(b.opponent)) -
            Number(relations.atWarWith.includes(a.opponent)) ||
          nearby(b.front) - nearby(a.front) ||
          b.front.length - a.front.length,
      )[0];
      if (!relations.atWarWith.includes(opponent)) {
        const plan: FrontPlan = {
          opponent,
          front,
          route: [],
          running: false,
          ...(planned?.has(opponent) ? { preparing: true } : {}),
        };
        if (g.deploymentControl === 'ai' && JSON.stringify(g.plan) === JSON.stringify(plan)) continue;
        groups[i] = { ...g, plan, deploymentControl: 'ai' };
        if (g.plan?.running) halt.add(g.id);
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
      if (g.deploymentControl === 'ai' && JSON.stringify(g.plan) === JSON.stringify(plan)) continue;
      if (g.plan?.running && !plan.running) halt.add(g.id);
      groups[i] = { ...g, plan, deploymentControl: 'ai' };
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
