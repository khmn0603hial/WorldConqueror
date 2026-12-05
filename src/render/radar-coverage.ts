import type { UiContext } from '../ui/context';
import { getScienceModifiers } from '../engine/science-tech';
import { MAP_WIDTH } from '../utils/mapWrap';
import { pathOf } from './geometry';
import type { CameraFrame } from './types';

const paths = new WeakMap<object, Path2D>();
const coverage = new WeakMap<UiContext, { key: string; ids: string[] }>();
export function drawRadarCoverage(g: CanvasRenderingContext2D, camera: CameraFrame, ctx: UiContext) {
  const id = ctx.ui.provinceId;
  const { construction: store } = ctx;
  const nation = store.nationId;
  if (
    !id ||
    !nation ||
    !ctx.ui.constructionMap ||
    store.placement ||
    !store.state.provinces[id]?.works.RADAR_TOWER ||
    store.context.profiles.get(id)?.ownerId !== nation
  )
    return;
  const radius = 1 + (getScienceModifiers(store.state, nation).radarRangeBonus ?? 0);
  const key = `${id}:${radius}`;
  let visible = coverage.get(ctx);
  if (!visible || visible.key !== key) {
    const ids = new Set([id]);
    let edge = [id];
    for (let hop = 0; hop < radius && edge.length; hop++) {
      const next: string[] = [];
      for (const source of edge)
        for (const neighbor of store.context.profiles.get(source)?.neighborIds ?? []) {
          if (ids.has(neighbor)) continue;
          ids.add(neighbor);
          next.push(neighbor);
        }
      edge = next;
    }
    visible = { key, ids: [...ids] };
    coverage.set(ctx, visible);
  }
  const mask = new Path2D();
  for (const provinceId of visible.ids) {
    const province = ctx.index.provinces.get(provinceId);
    if (!province) continue;
    let shape = paths.get(province);
    if (!shape) {
      shape = pathOf(province.geometry);
      paths.set(province, shape);
    }
    for (const wrap of [-MAP_WIDTH, 0, MAP_WIDTH])
      mask.addPath(shape, { a: camera.k, d: camera.k, e: camera.tx + wrap * camera.k, f: camera.ty });
  }
  g.save();
  g.fillStyle = '#76d9bf45';
  g.fill(mask, 'evenodd');
  g.strokeStyle = '#8ae6d0a0';
  g.lineWidth = 0.8;
  g.stroke(mask);
  g.restore();
}
