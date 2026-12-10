import type { Coordinate, World } from '../types/world';
import type { ConstructionContext, ConstructionState } from '../types/construction';
import type { Army } from '../types/army';
import { sameFaction } from './factions.ts';

export function defensePartner(s: ConstructionState, owner: string | undefined, unitNation: string) {
  return (
    !!owner &&
    (owner === unitNation ||
      sameFaction(s, owner, unitNation) ||
      s.resources?.nations[owner]?.transitAllies.includes(unitNation) === true)
  );
}
export function crossesRiver(
  a: Coordinate | undefined,
  b: Coordinate | undefined,
  rivers: World['terrain']['rivers'] = [],
) {
  if (!a || !b) return false;
  const turn = (p: Coordinate, q: Coordinate, r: Coordinate) =>
    (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
  return rivers.some((r) => {
    const [w, s, e, n] = r.bounds;
    if (
      Math.min(a[0], b[0]) > e ||
      Math.max(a[0], b[0]) < w ||
      Math.min(a[1], b[1]) > n ||
      Math.max(a[1], b[1]) < s
    )
      return false;
    return (r.geometry.type === 'LineString' ? [r.geometry.coordinates] : r.geometry.coordinates).some(
      (line) =>
        line.some(
          (v, i) =>
            i > 0 &&
            turn(a, b, v) * turn(a, b, line[i - 1]) < 0 &&
            turn(v, line[i - 1], a) * turn(v, line[i - 1], b) < 0,
        ),
    );
  });
}
export function retreatRoute(
  s: ConstructionState,
  c: ConstructionContext,
  a: Army,
  start: string,
  n: string,
  engaged: Set<string>,
) {
  const safe = (id: string) => {
    const holder = a.control[id] ?? a.annexed?.[id] ?? c.profiles.get(id)?.ownerId;
    return !engaged.has(id) && !!holder && (holder === n || sameFaction(s, n, holder));
  };
  const seen = new Set([start]),
    queue = (c.profiles.get(start)?.neighborIds ?? []).filter(safe).map((id) => [id, id]);
  for (let i = 0; i < queue.length; i++) {
    const [id, first] = queue[i];
    if (seen.has(id)) continue;
    seen.add(id);
    const p = c.profiles.get(id)!,
      built = s.provinces[id];
    if (
      p.victoryPoints ||
      built?.works.NAVAL_PORT ||
      built?.factorySlots.some((f) => f.type === 'SUPPLY_DEPOT')
    )
      return first;
    for (const adj of p.neighborIds) if (!seen.has(adj) && safe(adj)) queue.push([adj, first]);
  }
}
