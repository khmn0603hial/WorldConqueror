import type { AtlasApp } from '../app';
import { frontEdges } from '../render/front-edges';

export function cursorBorder(
  app: AtlasApp,
  province: string | undefined,
  x: number,
  y: number,
  borders: Map<string, string[]>,
  locked: string,
) {
  if (!province) return;
  const index = app.ctx.index.provinces;
  const near = new Set([province, ...(index.get(province)?.neighborIds ?? [])]);
  let best = Infinity,
    result: { id: string; enemy: string } | undefined;
  for (const [enemy, ids] of borders) {
    if (locked && enemy !== locked) continue;
    for (const id of ids) {
      if (!near.has(id)) continue;
      const p = index.get(id)!;
      for (const adj of p.neighborIds) {
        const q = index.get(adj);
        if (
          !q ||
          (app.ctx.construction.state.army?.control[adj] ?? q.ownerId) !== enemy ||
          (province !== id && province !== adj)
        )
          continue;
        for (const [a, b] of frontEdges(p, q)) {
          const [ax, ay] = app.map.screenPoint(a),
            [bx, by] = app.map.screenPoint(b);
          const dx = bx - ax,
            dy = by - ay;
          const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)));
          const distance = Math.hypot(ax + t * dx - x, ay + t * dy - y);
          if (distance < best) {
            best = distance;
            result = { id, enemy };
          }
        }
      }
    }
  }
  return result;
}

export function extendTrace(
  trail: string[],
  goal: string,
  allowed: string[],
  neighbors: (id: string) => string[],
) {
  const back = trail.indexOf(goal);
  if (back >= 0) return trail.slice(0, back + 1);
  const last = trail.at(-1);
  if (!last) return [goal];
  const candidates = new Set(allowed),
    prev = new Map<string, string>([[last, '']]),
    queue = [last];
  for (let i = 0; i < queue.length; i++) {
    for (const next of neighbors(queue[i])) {
      if (prev.has(next) || !candidates.has(next) || trail.includes(next)) continue;
      prev.set(next, queue[i]);
      if (next === goal) {
        const path = [next];
        while (prev.get(path[0]) !== last) path.unshift(prev.get(path[0])!);
        return [...trail, ...path];
      }
      queue.push(next);
    }
  }
  return trail;
}

export function borderPath(app: AtlasApp, id: string, other: string) {
  const store = app.ctx.construction;
  const p = app.ctx.index.provinces.get(id)!;
  return p.neighborIds
    .filter((q) => (store.state.army?.control[q] ?? store.context.profiles.get(q)?.ownerId) === other)
    .flatMap((q) => frontEdges(p, app.ctx.index.provinces.get(q)!))
    .map(([a, b]) => 'M' + app.map.screenPoint(a).join(',') + 'L' + app.map.screenPoint(b).join(','))
    .join('');
}
export function frontLayers(app: AtlasApp) {
  const store = app.ctx.construction;
  const layers = new Map<string, number[]>();
  for (const u of store.state.army?.groups ?? []) {
    if (u.nation !== store.nationId || !u.plan) continue;
    for (const id of u.plan.front) {
      const key = id + ':' + u.plan.opponent;
      const stack = layers.get(key) ?? [];
      stack.push(u.id);
      layers.set(key, stack);
    }
  }
  return layers;
}
