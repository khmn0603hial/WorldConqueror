import { fallbackSite } from '../engine/fallback-line';
import type { AtlasApp } from '../app';
import type { FrontPlan } from '../types/army';
import { frontEdges } from '../utils/front-edges';
import { invasionRoute } from '../engine/front-plans';

export function traceObjective(app: AtlasApp, plan: FrontPlan, id: string, objectives: Set<string>) {
  const store = app.ctx.construction;
  const route = invasionRoute(store.state, store.context, plan.front, plan.opponent, id);
  if (route.length < 2) return undefined;
  objectives.add(id);
  return route;
}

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

export function objectivePath(app: AtlasApp, ids: string[]) {
  const selected = new Set(ids);
  const provinces = app.ctx.index.provinces;
  return ids
    .map((id) => {
      const province = provinces.get(id);
      if (!province) return '';
      const outline = province.neighborIds
        .filter((neighbor) => !selected.has(neighbor) && provinces.has(neighbor))
        .flatMap((neighbor) => frontEdges(province, provinces.get(neighbor)!))
        .map(([a, b]) => `M${app.map.screenPoint(a).join(',')}L${app.map.screenPoint(b).join(',')}`)
        .join('');
      return outline || (ids.length === 1 ? hatchPath(app, [id]) : '');
    })
    .join('');
}
