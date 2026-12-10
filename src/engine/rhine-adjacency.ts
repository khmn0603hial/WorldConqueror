import type { World } from '../types/world';
import { frontEdges } from '../utils/front-edges.ts';

export function restoreRhineAdjacency(world: World): World {
  const states = new Map(world.states.map((state) => [state.id, state]));
  const region = (id: string) => states.get(id)?.historicalRegion ?? states.get(id)?.name ?? '';
  const alsace = world.provinces.filter(
    (p) => p.ownerId === 'FRA' && /알자스|로렌/.test(region(p.stateId)),
  );
  const baden = world.provinces.filter((p) => p.ownerId === 'GER' && region(p.stateId).includes('바덴'));
  const add = new Map<string, Set<string>>();
  function link(from: string, to: string) {
    const ids = add.get(from) ?? new Set<string>();
    ids.add(to);
    add.set(from, ids);
  }
  const tolerance = 0.00015;
  for (const a of alsace)
    for (const b of baden) {
      if (a.neighborIds.includes(b.id) && b.neighborIds.includes(a.id)) continue;
      if (
        a.bounds[0] > b.bounds[2] + tolerance ||
        b.bounds[0] > a.bounds[2] + tolerance ||
        a.bounds[1] > b.bounds[3] + tolerance ||
        b.bounds[1] > a.bounds[3] + tolerance
      )
        continue;
      const boundary = frontEdges(a, b).reduce(
        (sum, [from, to]) => sum + Math.hypot(to[0] - from[0], to[1] - from[1]),
        0,
      );
      if (boundary <= tolerance) continue;
      link(a.id, b.id);
      link(b.id, a.id);
    }
  if (!add.size) return world;
  return {
    ...world,
    provinces: world.provinces.map((p) =>
      add.has(p.id) ? { ...p, neighborIds: [...new Set([...p.neighborIds, ...add.get(p.id)!])] } : p,
    ),
  };
}
