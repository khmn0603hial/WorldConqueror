import type { AtlasApp } from '../app';
import { frontEdges } from '../utils/front-edges.ts';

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

export function provinceUnderPointer(app: AtlasApp, map: HTMLCanvasElement, e: PointerEvent) {
  const r = map.getBoundingClientRect();
  return app.map.provinceAt(e.clientX - r.left, e.clientY - r.top)?.id;
}

export function dragFront(
  app: AtlasApp,
  map: HTMLCanvasElement,
  e: PointerEvent,
  borders: Map<string, string[]>,
  enemy: string,
  trail: string[],
) {
  const hit = document.elementFromPoint(e.clientX, e.clientY)?.closest<SVGElement>('[data-front]');
  const r = map.getBoundingClientRect();
  const id =
    hit?.dataset.other === enemy
      ? hit.dataset.front
      : cursorBorder(
          app,
          provinceUnderPointer(app, map, e),
          e.clientX - r.left,
          e.clientY - r.top,
          borders,
          enemy,
        )?.id;
  return id
    ? extendTrace(
        trail,
        id,
        borders.get(enemy) ?? [],
        (province) => app.ctx.index.provinces.get(province)!.neighborIds,
      )
    : trail;
}

export function tracePreview(
  app: AtlasApp,
  mode: string,
  borders: Map<string, string[]>,
  anchor: string,
  trail: string[],
  enemy: string,
  color: string,
) {
  const nodes: string[] = [];
  const point = (id: string) => app.map.screenPoint(app.ctx.index.provinces.get(id)!.center);
  const seam = (id: string, other: string) => borderPath(app, id, other);
  if (mode === 'front' || mode === 'trace')
    for (const [other, ids] of borders)
      for (const id of ids)
        nodes.push(
          `<path d="${seam(id, other)}" fill="none" stroke="#88ffe0" stroke-width="7" stroke-dasharray="6 3" class="front-pulse" data-front="${id}" data-other="${other}"/>`,
        );
  if (anchor) {
    const [x, y] = point(anchor);
    nodes.push(
      mode === 'front' || mode === 'trace'
        ? trail
            .map(
              (id) =>
                `<path d="${seam(id, enemy)}" stroke="#fff3af" stroke-width="6" stroke-dasharray=".1 8" stroke-linecap="round" fill="none" pointer-events="none"/>`,
            )
            .join('')
        : `<polyline points="${trail.map((id) => point(id).join(',')).join(' ')}" fill="none" stroke="${color}" stroke-width="8"/>`,
      mode === 'trace' ? '' : `<circle cx="${x}" cy="${y}" r="5" fill="white"/>`,
    );
  }
  return nodes.join('');
}

export function operationRunner(app: AtlasApp, nation: string, plan: import('../types/army').FrontPlan) {
  if (
    !plan.running ||
    plan.route.length < 2 ||
    !app.ctx.construction.state.resources?.nations[nation]?.atWarWith.includes(plan.opponent)
  )
    return '';
  const d =
    'M' +
    plan.route
      .map((id) => app.map.screenPoint(app.ctx.index.provinces.get(id)!.center).join(','))
      .join(' L');
  return `<path class="front-runner" d="M-9 -6L5 0L-9 6L-5 0Z" style="offset-path:path('${d}');animation-delay:${-(performance.now() % 1800)}ms"/>`;
}
