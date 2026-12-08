import { fallbackSite } from '../engine/fallback-line';
import type { AtlasApp } from '../app';
import type { FrontPlan } from '../types/army';

export function planningArea(
  app: AtlasApp,
  mode: string,
  borders: Map<string, string[]>,
  plan?: FrontPlan,
) {
  if (mode === 'fallback') {
    const store = app.ctx.construction;
    return [...store.context.profiles.keys()].filter((id) =>
      fallbackSite(store.state, store.context, store.nationId!, id),
    );
  }
  if (mode === 'front' || mode === 'trace') return [...new Set([...borders.values()].flat())];
  if (!plan || (mode !== 'advance' && mode !== 'offensive')) return [];
  const result = new Set<string>();
  const queue = [...plan.front];
  for (let i = 0; i < queue.length; i++) {
    for (const id of app.ctx.index.provinces.get(queue[i])?.neighborIds ?? []) {
      const p = app.ctx.index.provinces.get(id);
      if (
        !p ||
        result.has(id) ||
        (app.ctx.construction.state.army?.control[id] ?? p.ownerId) !== plan.opponent
      )
        continue;
      result.add(id);
      queue.push(id);
    }
  }
  return [...result];
}

export function hatchPath(app: AtlasApp, ids: string[]) {
  const paths: string[] = [];
  for (const id of ids) {
    const g = app.ctx.index.provinces.get(id)!.geometry;
    for (const poly of g.type === 'Polygon' ? [g.coordinates] : g.coordinates)
      for (const ring of poly)
        paths.push('M' + ring.map((pt) => app.map.screenPoint(pt).join(',')).join('L') + 'Z');
  }
  return paths.join('');
}
