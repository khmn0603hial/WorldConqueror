import type { Corps } from '../types/army';
import type { ConstructionContext, ConstructionState } from '../types/construction';

type Entry = { path: readonly string[] } | { blockedAt: string };
const caches = new WeakMap<ConstructionContext, Map<string, Entry>>();
const portKeys = new WeakMap<ConstructionState['provinces'], string>();

function accessKey(s: ConstructionState, c: ConstructionContext, nation: string) {
  let ports = portKeys.get(s.provinces);
  if (ports === undefined) {
    ports = [...c.profiles.values()]
      .filter((p) => p.isCoastal && s.provinces[p.id]?.works.NAVAL_PORT)
      .map((p) => p.id)
      .join(',');
    portKeys.set(s.provinces, ports);
  }
  const diplomacy = s.resources?.nations[nation];
  return JSON.stringify([
    s.army?.control,
    s.army?.annexed,
    s.army?.factions,
    diplomacy?.atWarWith,
    diplomacy?.transitAllies,
    ports,
  ]);
}

export function sharedMovementPath(
  s: ConstructionState,
  c: ConstructionContext,
  unit: Corps,
  profile: string,
  from: string,
  goal: string,
  friendlyOnly: boolean,
  canTraverse: (from: string, to: string) => boolean,
  find: () => string[] | null,
): readonly string[] | null {
  let cache = caches.get(c);
  if (!cache) caches.set(c, (cache = new Map()));
  const key = JSON.stringify([unit.nation, profile, from, goal, friendlyOnly]);
  const entry = cache.get(key);
  if (entry) {
    if ('path' in entry) {
      if (entry.path.every((id, i, path) => canTraverse(path[i - 1] ?? from, id))) return entry.path;
    } else if (accessKey(s, c, unit.nation) === entry.blockedAt) return null;
    cache.delete(key);
  }
  const path = find();
  if (cache.size >= 4096) cache.delete(cache.keys().next().value!);
  cache.set(key, path ? { path } : { blockedAt: accessKey(s, c, unit.nation) });
  return path;
}
