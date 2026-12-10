import type { Army, Corps, FrontPlan } from '../types/army';
import type { ConstructionContext, ConstructionState } from '../types/construction';
import { alliedDeploymentShare, deploymentZone, type DeploymentZone } from './bot-front-deployment.ts';
import { borderSections, frontage } from './front-plans.ts';
import { fallbackSite } from './fallback-line.ts';
import { getGreatCircleDistanceKm } from '../utils/mapWrap.ts';

export interface DefensePost {
  front: string[];
  units: number;
  opponent?: string;
}
type Border = { front: string[]; opponent: string; zone: DeploymentZone };

export function desiredDefensePosts(
  s: ConstructionState,
  c: ConstructionContext,
  nation: string,
  size: number,
  wars: readonly string[],
  threats: ReadonlySet<string> | undefined,
  portIds: readonly string[],
): DefensePost[] {
  const enemies = new Set([...wars, ...(threats ?? [])]);
  const borders: Border[] = [];
  if (enemies.size) {
    for (const [opponent, ids] of frontage(s, c, nation)) {
      if (!enemies.has(opponent)) continue;
      const zones = new Map<DeploymentZone, string[]>();
      for (const id of ids) {
        const zone = deploymentZone(s, c, nation, id);
        const sites = zones.get(zone) ?? [];
        sites.push(id);
        zones.set(zone, sites);
      }
      for (const [zone, sites] of zones)
        for (const front of borderSections(c, sites)) borders.push({ opponent, zone, front });
    }
  }
  const active = borders.filter((b) => !wars.includes(b.opponent));
  const wartime = borders.filter((b) => wars.includes(b.opponent));
  const claimed = new Set<string>();
  const unique: Border[] = [];
  for (const list of [wartime, active])
    for (const b of list.sort((a, b) => b.front.length - a.front.length)) {
      const available = b.front.filter((id) => !claimed.has(id));
      for (const id of available) claimed.add(id);
      for (const front of borderSections(c, available)) unique.push({ ...b, front });
    }
  const homeShare = 1 - alliedDeploymentShare(nation);
  const ports = portIds.filter((id) => fallbackSite(s, c, nation, id));
  const portCount = ports.length ? Math.round(size * homeShare * 0.1) : 0;
  const posts: DefensePost[] = [];
  if (portCount) {
    const majorPorts = [...ports]
      .sort(
        (a, b) =>
          (s.provinces[b]?.works.NAVAL_PORT ?? 0) - (s.provinces[a]?.works.NAVAL_PORT ?? 0) ||
          (c.profiles.get(b)?.victoryPoints ?? 0) - (c.profiles.get(a)?.victoryPoints ?? 0) ||
          a.localeCompare(b),
      )
      .slice(0, portCount);
    for (const [i, id] of majorPorts.entries())
      posts.push({
        front: [id],
        units: Math.floor(portCount / majorPorts.length) + Number(i < portCount % majorPorts.length),
      });
  }
  const home = unique.filter((b) => b.zone === 'home');
  const allied = unique.filter((b) => b.zone === 'allied');
  const allot = (borders: Border[], count: number) => {
    const assigned = borders.map((b) => ({ ...b, units: 0 }));
    for (let i = 0; i < count && assigned.length; i++) {
      let best = assigned[0];
      const weight = (b: (typeof assigned)[number]) =>
        (b.front.length * (wars.includes(b.opponent) ? 2 : 1)) / (b.units + 1);
      for (const candidate of assigned) if (weight(candidate) > weight(best)) best = candidate;
      best.units++;
    }
    posts.push(
      ...assigned
        .filter((b) => b.units)
        .map(({ front, opponent, units }) => ({ front, opponent, units })),
    );
  };
  const alliedCount = Math.round(size * alliedDeploymentShare(nation));
  allot(allied, home.length ? alliedCount : Math.min(size - portCount, Math.max(1, alliedCount)));
  allot(home, size - alliedCount - portCount);
  if (!home.length && !allied.length) allot(unique, size - portCount);
  return posts;
}

type Group = NonNullable<Army['groups']>[number];
export function matchDefensePosts(
  c: ConstructionContext,
  nation: string,
  units: Corps[],
  existing: Group[],
  posts: DefensePost[],
  next: number,
  planFor: (post: DefensePost, assigned: Corps[], group?: Group) => FrontPlan | undefined,
) {
  const groups: Group[] = [];
  const assignments = new Map<number, { id: number; clear: boolean }>();
  const available = new Set(units);
  const spare = new Set(existing);
  for (const post of posts) {
    const sites = new Set(post.front);
    const compatible = [...spare].filter((g) =>
      post.opponent ? g.plan?.opponent === post.opponent : g.fallback?.includes(post.front[0]),
    );
    const overlap = (g: Group) =>
      (g.plan?.front ?? g.fallback ?? []).filter((id) => sites.has(id)).length;
    const group = compatible.sort((a, b) => overlap(b) - overlap(a) || a.id - b.id)[0];
    const id = group?.id ?? next++;
    if (group) spare.delete(group);
    const anchor = c.profiles.get(post.front[Math.floor(post.front.length / 2)])?.center;
    const candidates = [...available].map((u) => {
      const center = c.profiles.get(u.location)?.center;
      return { u, distance: center && anchor ? getGreatCircleDistanceKm(center, anchor) : Infinity };
    });
    const assigned = candidates
      .sort(
        (a, b) =>
          (group ? Number(b.u.group === id) - Number(a.u.group === id) : 0) ||
          Number(sites.has(b.u.location)) - Number(sites.has(a.u.location)) ||
          a.distance - b.distance ||
          a.u.id - b.u.id,
      )
      .slice(0, post.units)
      .map(({ u }) => u);
    const plan = planFor(post, assigned, group);
    const fallback = post.opponent ? undefined : post.front;
    groups.push({
      ...group,
      id,
      nation,
      plan,
      fallback,
      deploymentControl: 'ai',
      ...(fallback ? { name: '항구 방어' } : {}),
    });
    const sameFront =
      group && JSON.stringify(group.plan?.front ?? group.fallback) === JSON.stringify(post.front);
    for (const u of assigned) {
      available.delete(u);
      assignments.set(u.id, {
        id,
        clear: u.group !== id || !sameFront || (!!group?.plan?.running && !plan?.running),
      });
    }
  }
  return { groups, assignments, next };
}
