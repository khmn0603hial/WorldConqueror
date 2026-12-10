import { alliedDeploymentShare, deploymentZone } from './bot-front-deployment.ts';
import type { ConstructionContext, ConstructionState } from '../types/construction';
import type { Army, Corps } from '../types/army';
import { borderSections, frontage } from './front-plans.ts';
import { fallbackSite } from './fallback-line.ts';
import { getGreatCircleDistanceKm } from '../utils/mapWrap.ts';

export function seedBorderDefense(
  s: ConstructionState,
  c: ConstructionContext,
  player: string | null,
  onlyNation?: string,
): ConstructionState {
  const army = s.army;
  if (!army) return s;
  const groups: NonNullable<Army['groups']> = [...(army.groups ?? [])];
  const ordered = new Set(groups.filter((g) => g.plan || g.fallback?.length).map((g) => g.id));
  const available = new Map<string, Corps[]>();
  for (const unit of army.corps) {
    if (
      (onlyNation && unit.nation !== onlyNation) ||
      unit.nation === player ||
      (!onlyNation && (unit.target || unit.march)) ||
      (unit.group && ordered.has(unit.group))
    )
      continue;
    const units = available.get(unit.nation) ?? [];
    units.push(unit);
    available.set(unit.nation, units);
  }
  const placements = new Map<number, number>();
  let next = army.next;
  const assign = (group: Omit<NonNullable<Army['groups']>[number], 'id'>, units: Corps[]) => {
    const id = next++;
    groups.push({ ...group, id, deploymentControl: 'ai' });
    for (const unit of units) placements.set(unit.id, id);
  };
  const ports = [...c.profiles.values()].filter((p) => (s.provinces[p.id]?.works.NAVAL_PORT ?? 0) > 0);
  for (const [nation, units] of available) {
    const enemies = s.resources?.nations[nation]?.atWarWith ?? [];
    const lines = [...frontage(s, c, nation)]
      .flatMap(([opponent, ids]) =>
        (['home', 'allied', 'other'] as const).flatMap((zone) =>
          borderSections(
            c,
            ids.filter((id) => deploymentZone(s, c, nation, id) === zone),
          ).map((front) => ({ opponent, front, zone })),
        ),
      )
      .sort(
        (a, b) =>
          Number(enemies.includes(b.opponent)) - Number(enemies.includes(a.opponent)) ||
          b.front.length - a.front.length,
      );
    const reserve = lines.length ? Math.min(3, Math.floor(units.length / 5)) : Math.min(3, units.length);
    for (const port of ports.filter((p) => fallbackSite(s, c, nation, p.id)).slice(0, reserve)) {
      const distance = (unit: Corps) => {
        const origin = c.profiles.get(unit.location)?.center;
        return origin && port.center ? getGreatCircleDistanceKm(origin, port.center) : Infinity;
      };
      units.sort((a, b) => distance(a) - distance(b));
      assign({ nation, name: '항구 방어', fallback: [port.id] }, units.splice(0, 1));
    }
    const home = lines.filter((line) => line.zone === 'home');
    const allied = lines.filter((line) => line.zone === 'allied');
    const deploy = (sites: typeof lines, assigned: Corps[]) => {
      const active = sites.slice(0, assigned.length);
      for (const [i, { opponent, front }] of active.entries())
        assign(
          { nation, plan: { opponent, front, route: [], running: false } },
          assigned.filter((_, index) => index % active.length === i),
        );
    };
    if (home.length && allied.length) {
      const ranked = [...units].sort(
        (a, b) =>
          Number(deploymentZone(s, c, nation, b.location) === 'allied') -
          Number(deploymentZone(s, c, nation, a.location) === 'allied'),
      );
      const count = Math.round(ranked.length * alliedDeploymentShare(nation));
      deploy(allied, ranked.slice(0, count));
      deploy(home, ranked.slice(count));
    } else deploy(home.length ? home : allied.length ? allied : lines, units);
  }
  if (!placements.size) return s;
  const corps = army.corps.map((u) =>
    placements.has(u.id) ? { ...u, group: placements.get(u.id) } : u,
  );
  const used = new Set(corps.map((u) => u.group));
  return {
    ...s,
    army: { ...army, corps, groups: groups.filter((g) => used.has(g.id) || ordered.has(g.id)), next },
  };
}
