import type { ConstructionContext, ConstructionState } from '../types/construction';
import { techLevel } from './research.ts';
import { sameFaction } from './factions.ts';
import type { Corps } from '../types/army';

export const divisionReconRange = (level: number) => 1 + 3 * Math.max(0, level - 1);
export function canObserveDivision(
  s: ConstructionState,
  c: ConstructionContext,
  viewer: string,
  unit: Pick<Corps, 'nation' | 'location'>,
  location = unit.location,
) {
  return (
    unit.nation === viewer ||
    sameFaction(s, viewer, unit.nation) ||
    divisionVisible(s, c, viewer, location)
  );
}
const cache = new WeakMap<ConstructionState, Map<ConstructionContext, Map<string, Set<string>>>>();

export function divisionVisible(
  s: ConstructionState,
  c: ConstructionContext,
  n: string,
  location: string,
) {
  const holder = (id: string) =>
    s.army?.control[id] ?? s.army?.annexed?.[id] ?? c.profiles.get(id)?.ownerId;
  if (holder(location) === n || c.profiles.get(location)?.neighborIds.some((id) => holder(id) === n))
    return true;
  const range = divisionReconRange(techLevel(s, n, 'SUPPORT_EQ'));
  if (range === 1) return false;
  let contexts = cache.get(s);
  if (!contexts) cache.set(s, (contexts = new Map()));
  let nations = contexts.get(c);
  if (!nations) contexts.set(c, (nations = new Map()));
  let visible = nations.get(n);
  if (!visible) {
    const border = [...c.profiles.values()]
      .filter((p) => holder(p.id) === n && p.neighborIds.some((id) => holder(id) !== n))
      .map((p) => p.id);
    const queue = [
      ...new Set([
        ...border,
        ...(s.army?.corps.filter((unit) => unit.nation === n).map((unit) => unit.location) ?? []),
      ]),
    ];
    visible = new Set(queue);
    for (let step = 0, i = 0; step < range && i < queue.length; step++) {
      const end = queue.length;
      for (; i < end; i++) {
        for (const neighbor of c.profiles.get(queue[i])?.neighborIds ?? []) {
          if (visible.has(neighbor)) continue;
          visible.add(neighbor);
          queue.push(neighbor);
        }
      }
    }
    nations.set(n, visible);
  }
  return visible.has(location);
}
