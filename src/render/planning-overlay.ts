import { PARTY_COLORS, statePoliticalProfile } from '../engine/politics';
import { pathOf } from './geometry';
import { canConstruct } from '../engine/construction/rules';
import type { UiContext } from '../ui/context';
import type { CameraFrame } from './types';
import { MAP_WIDTH } from '../utils/mapWrap';
const paths = new WeakMap<object, Path2D>();
const patterns = new WeakMap<CanvasRenderingContext2D, CanvasPattern[]>();
const eligibility = new WeakMap<
  object,
  {
    state: UiContext['construction']['state'];
    type: string;
    nation: string;
    values: Map<string, boolean>;
  }
>();
export function drawPlanning(g: CanvasRenderingContext2D, camera: CameraFrame, ctx: UiContext) {
  const { ui, construction: store } = ctx,
    id = store.nationId,
    type = ui.constructionMap ? store.placement : null;
  if (!id || (!type && !ui.civicMap)) return;
  if (!type && ui.tab === 'politics') {
    drawStatePolitics(g, camera, ctx, id);
    return;
  }
  let checks = eligibility.get(store);
  if (!checks || checks.state !== store.state || checks.type !== type || checks.nation !== id) {
    checks = { state: store.state, type: type ?? '', nation: id, values: new Map() };
    eligibility.set(store, checks);
  }
  let colors = patterns.get(g);
  if (!colors) {
    colors = ['#eac84d', '#458bd5'].map((color) => {
      const tile = document.createElement('canvas');
      tile.width = tile.height = 10;
      const pen = tile.getContext('2d')!;
      pen.strokeStyle = color;
      pen.lineWidth = 2;
      pen.beginPath();
      pen.moveTo(-2, 2);
      pen.lineTo(2, -2);
      pen.moveTo(0, 10);
      pen.lineTo(10, 0);
      pen.moveTo(8, 12);
      pen.lineTo(12, 8);
      pen.stroke();
      return g.createPattern(tile, 'repeat')!;
    });
    patterns.set(g, colors);
  }
  const masks = type ? [new Path2D(), new Path2D()] : null;
  const occupied = new Set<string>();
  for (const p of ctx.world.provinces) {
    if (type ? p.ownerId !== id || p.controllerId !== id : p.controllerId !== id) continue;
    const [left, south, right, north] = p.bounds;
    const top = (90 - north) * camera.k + camera.ty,
      bottom = (90 - south) * camera.k + camera.ty;
    if (top > camera.height || bottom < 0) continue;
    for (const offset of [-MAP_WIDTH, 0, MAP_WIDTH]) {
      const tx = camera.tx + (180 + offset) * camera.k;
      if (left * camera.k + tx > camera.width || right * camera.k + tx < 0) continue;
      if (type) {
        let allowed = checks.values.get(p.id);
        if (allowed === undefined) {
          allowed = canConstruct(store.state, store.context, id, p.id, type).ok;
          checks.values.set(p.id, allowed);
        }
        let path = paths.get(p);
        if (!path) {
          path = pathOf(p.geometry);
          paths.set(p, path);
        }
        masks![allowed ? 0 : 1].addPath(path, {
          a: camera.k,
          d: camera.k,
          e: camera.tx + offset * camera.k,
          f: camera.ty,
        });
      } else {
        const province = store.state.provinces[p.id];
        const factories =
          province?.factorySlots.filter((f) =>
            [
              'CIVILIAN_COMPLEX',
              'MILITARY_ARSENAL',
              'HEAVY_SMELTER',
              'POWER_STATION',
              'SYNTHETIC_PLANT',
            ].includes(f.type),
          ).length ?? 0;
        const unemployment = store.state.nations[id]?.unemployment ?? 0;
        const risk = Math.min(100, unemployment * 2 + (province?.unrestRisk ?? 0) * 100);
        if (ui.tab === 'economy' && !factories && risk < 40) continue;
        const x = p.center[0] * camera.k + tx,
          y = (90 - p.center[1]) * camera.k + camera.ty;
        const cell = `${Math.floor(x / 66)}:${Math.floor(y / 26)}`;
        if (occupied.has(cell)) continue;
        occupied.add(cell);
        g.font = 'bold 11px sans-serif';
        g.textAlign = 'center';
        g.fillStyle = risk >= 40 ? '#812f2be8' : '#203c2ee8';
        g.fillRect(x - 31, y - 9, 62, 17);
        g.fillStyle = '#fff3d1';
        g.fillText(`⚙ ${factories} · ${risk.toFixed(0)}%`, x, y + 4);
      }
    }
  }
  if (masks) {
    g.save();
    g.globalAlpha = 0.62;
    masks.forEach((mask, i) => {
      g.fillStyle = colors[i];
      g.fill(mask, 'evenodd');
    });
    g.restore();
  }
}

function drawStatePolitics(
  g: CanvasRenderingContext2D,
  camera: CameraFrame,
  ctx: UiContext,
  id: string,
) {
  const store = ctx.construction;
  for (const state of ctx.world.states) {
    if (state.controllerId !== id) continue;
    const [left, south, right, north] = state.bounds;
    if ((90 - north) * camera.k + camera.ty > camera.height || (90 - south) * camera.k + camera.ty < 0)
      continue;
    const { popularity, risk } = statePoliticalProfile(store.state, id, state.provinceIds);
    const total = popularity.reduce((sum, value) => sum + value, 0) || 1;
    const party = popularity.indexOf(Math.max(...popularity));
    let path = paths.get(state);
    if (!path) {
      path = pathOf(state.geometry);
      paths.set(state, path);
    }
    for (const offset of [-MAP_WIDTH, 0, MAP_WIDTH]) {
      const tx = camera.tx + (180 + offset) * camera.k;
      if (left * camera.k + tx > camera.width || right * camera.k + tx < 0) continue;
      g.save();
      g.translate(camera.tx + offset * camera.k, camera.ty);
      g.scale(camera.k, camera.k);
      g.fillStyle = ['#a4493d40', '#52779a40', '#82744740', '#54504940'][party];
      g.strokeStyle = risk >= 40 ? '#b85c4c' : '#778f78';
      g.lineWidth = 1 / camera.k;
      g.fill(path, 'evenodd');
      g.stroke(path);
      g.restore();
      const x = state.center[0] * camera.k + tx,
        y = (90 - state.center[1]) * camera.k + camera.ty;
      const radius = Math.max(4, Math.min(23, Math.min(right - left, north - south) * camera.k * 0.37));
      let angle = -Math.PI / 2;
      popularity.forEach((value, i) => {
        if (!value) return;
        const end = angle + (Math.PI * 2 * value) / total;
        g.fillStyle = PARTY_COLORS[i];
        g.beginPath();
        g.moveTo(x, y);
        g.arc(x, y, radius, angle, end);
        g.closePath();
        g.fill();
        angle = end;
      });
      g.beginPath();
      g.arc(x, y, radius, 0, Math.PI * 2);
      g.strokeStyle = '#f3dfac';
      g.lineWidth = 1;
      g.stroke();
      if (radius < 13) continue;
      g.beginPath();
      g.arc(x, y, radius * 0.56, 0, Math.PI * 2);
      g.fillStyle = risk >= 40 ? '#812f2b' : '#203c2e';
      g.fill();
      g.font = 'bold 8px sans-serif';
      g.textAlign = 'center';
      g.fillStyle = '#fff3d1';
      g.fillText(`${Math.round(risk)}%`, x, y + 3);
    }
  }
}
