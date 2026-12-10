import type { World } from '../types';
import type { CountryLabel } from './country-labels.ts';
import { getShortestDeltaX } from '../utils/mapWrap.ts';
export function controlledCountryLabels(
  world: World,
  base: CountryLabel[],
  control: Record<string, string>,
  blocs?: Map<string, string>,
) {
  const provinces = new Map(world.provinces.map((p) => [p.id, p])),
    affected = new Set<string>();
  for (const [id, n] of Object.entries(control)) {
    const p = provinces.get(id);
    if (p && p.ownerId !== n) {
      affected.add(p.ownerId);
      affected.add(n);
    }
  }
  for (const [member, leader] of blocs ?? []) {
    affected.add(member);
    affected.add(leader);
  }
  const owner = (p: World['provinces'][number]) => {
    const nation = control[p.id] ?? p.ownerId;
    return blocs?.get(nation) ?? nation;
  };
  for (const [child, parent] of [
    ['PHI', 'USA'],
    ['VIN', 'FRA'],
    ['ISM', 'ITA'],
    ['KGG', 'JPN'],
  ]) {
    if (world.countries.some((c) => c.id === child)) affected.add(parent);
  }
  if (!affected.size) return base;
  const names = new Map(world.countries.map((c) => [c.id, c.name])),
    out = base.filter((l) => !affected.has(l.nation));
  const seen = new Set<string>();
  for (const seed of world.provinces) {
    const nation = owner(seed);
    if (seen.has(seed.id) || !affected.has(nation)) continue;
    const cluster = [seed];
    seen.add(seed.id);
    for (let i = 0; i < cluster.length; i++)
      for (const id of cluster[i].neighborIds) {
        const p = provinces.get(id);
        if (!p || seen.has(id) || owner(p) !== nation) continue;
        seen.add(id);
        cluster.push(p);
      }
    const points = cluster.map((p) => ({
      p,
      x: seed.center[0] + getShortestDeltaX(seed.center[0], p.center[0]),
      y: p.center[1],
      weight: Math.max(0.01, Math.min(80, p.bounds[2] - p.bounds[0]) * (p.bounds[3] - p.bounds[1])),
    }));
    const weight = points.reduce((v, p) => v + p.weight, 0);
    const x = points.reduce((v, p) => v + p.x * p.weight, 0) / weight,
      y = points.reduce((v, p) => v + p.y * p.weight, 0) / weight;
    const pivot = points.reduce((a, b) =>
      Math.hypot(a.x - x, a.y - y) < Math.hypot(b.x - x, b.y - y) ? a : b,
    );
    const width =
      Math.max(...points.map((p) => p.x + Math.min(6, (p.p.bounds[2] - p.p.bounds[0]) / 2))) -
      Math.min(...points.map((p) => p.x - Math.min(6, (p.p.bounds[2] - p.p.bounds[0]) / 2)));
    const variance = points.reduce((sum, p) => sum + p.weight * (p.x - x) ** 2, 0);
    const slope = Math.max(
      -0.6,
      Math.min(
        0.6,
        variance ? points.reduce((sum, p) => sum + p.weight * (p.x - x) * (p.y - y), 0) / variance : 0,
      ),
    );
    const half = width * 0.29,
      name = names.get(nation);
    if (!name || half < 0.28) continue;
    out.push({
      nation,
      name,
      start: [pivot.x - half, pivot.y - half * slope],
      end: [pivot.x + half, pivot.y + half * slope],
      depth: Math.max(0.5, Math.sqrt(weight)),
    });
  }
  return out;
}
