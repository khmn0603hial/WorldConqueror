import type { UiContext } from '../ui/context';
import type { CameraFrame } from './types';
import { pathOf } from './geometry';
import { edgeKey, isSupplyHub, network, portLevel, supplyAccess } from '../engine/railway';
import { supplyField } from '../engine/supply';
import { getShortestDeltaX, MAP_WIDTH } from '../utils/mapWrap';
const paths = new WeakMap<object, Path2D>();
const patterns = new WeakMap<CanvasRenderingContext2D, CanvasPattern>();
export function drawSupplyMap(g: CanvasRenderingContext2D, f: CameraFrame, ctx: UiContext) {
  const { ui, construction: s } = ctx,
    n = s.nationId;
  if (!n || (!ui.supplyMap && !ui.railStops)) return;
  const supply = supplyField(s.state, s.context),
    net = network(s.state, s.context);
  let hatch = patterns.get(g);
  if (!hatch) {
    const tile = document.createElement('canvas');
    tile.width = tile.height = 10;
    const pen = tile.getContext('2d')!;
    pen.strokeStyle = '#ffe372';
    pen.lineWidth = 2;
    pen.beginPath();
    pen.moveTo(-1, 11);
    pen.lineTo(11, -1);
    pen.stroke();
    hatch = g.createPattern(tile, 'repeat')!;
    patterns.set(g, hatch);
  }
  for (const p of ctx.world.provinces) {
    if (!supplyAccess(s.state, s.context, n, p.id)) continue;
    const profile = s.context.profiles.get(p.id);
    const [w, south, e, north] = p.bounds;
    if ((90 - north) * f.k + f.ty > f.height || (90 - south) * f.k + f.ty < 0) continue;
    const score = supply.get(p.id) ?? 0;
    for (const offset of [-MAP_WIDTH, 0, MAP_WIDTH]) {
      const tx = f.tx + offset * f.k;
      if ((w + 180) * f.k + tx > f.width || (e + 180) * f.k + tx < 0) continue;
      const local = paths.get(p) ?? pathOf(p.geometry);
      paths.set(p, local);
      const poly = new Path2D();
      poly.addPath(local, { a: f.k, d: f.k, e: tx, f: f.ty });
      if (ui.supplyMap) {
        g.fillStyle = `hsla(${score * 2.2},75%,${47 - score * 0.19}%,.72)`;
        g.fill(poly, 'evenodd');
      }
      if (
        ui.railStops &&
        (p.cityId || p.isCapital || ui.railShift || (profile && isSupplyHub(s.state, profile)))
      ) {
        g.fillStyle = hatch;
        g.fill(poly, 'evenodd');
      }
      if (ui.railStops?.includes(p.id)) {
        g.strokeStyle = '#fff8bf';
        g.lineWidth = 2;
        g.stroke(poly);
      }
    }
  }
  const xy = (id: string) => {
    const p = ctx.index.provinces.get(id);
    if (!p) return null;
    const x = (p.center[0] + 180) * f.k + f.tx,
      period = f.k * MAP_WIDTH;
    return [x + Math.round((f.width / 2 - x) / period) * period, (90 - p.center[1]) * f.k + f.ty];
  };
  for (const { a, b, level } of Object.values(net.rails)) {
    if (!supplyAccess(s.state, s.context, n, a) && !supplyAccess(s.state, s.context, n, b)) continue;
    const start = xy(a),
      end = xy(b);
    if (!start || !end) continue;
    const x = start[0] + getShortestDeltaX(start[0] / f.k, end[0] / f.k) * f.k;
    if (
      Math.max(start[0], x) < 0 ||
      Math.min(start[0], x) > f.width ||
      Math.max(start[1], end[1]) < 0 ||
      Math.min(start[1], end[1]) > f.height
    )
      continue;
    g.strokeStyle =
      supplyAccess(s.state, s.context, n, a) && supplyAccess(s.state, s.context, n, b)
        ? '#daebfc'
        : '#591b23';
    g.lineWidth = Math.min(4, 1 + level * 0.5);
    g.beginPath();
    g.moveTo(start[0], start[1]);
    g.lineTo(x, end[1]);
    g.stroke();
  }
  if (!ui.supplyMap) return;
  for (const p of s.context.profiles.values()) {
    if (!supplyAccess(s.state, s.context, n, p.id) || !isSupplyHub(s.state, p)) continue;
    const point = xy(p.id);
    if (!point || point[0] < 0 || point[0] > f.width || point[1] < 0 || point[1] > f.height) continue;
    const d = net.deliveries[p.id];
    if (f.k / f.baseScale >= 2 || d) {
      g.font = 'bold 12px sans-serif';
      g.lineWidth = 3;
      g.strokeStyle = '#142438';
      g.fillStyle = '#f0f8ff';
      const label = `${portLevel(s.state, p.id) > 0 ? '⚓' : '▣'} ${d?.stock ?? 0}%`;
      g.strokeText(label, point[0] + 5, point[1]);
      g.fillText(label, point[0] + 5, point[1]);
    }
    if (d && d.route.length > 1) {
      let i = 0,
        elapsed = d.progress;
      for (; i < d.route.length - 2; i++) {
        const ticks = net.rails[edgeKey(d.route[i], d.route[i + 1])] ? 1 : 2;
        if (elapsed < ticks) break;
        elapsed -= ticks;
      }
      const a = xy(d.route[i]),
        b = xy(d.route[i + 1]);
      if (a && b) {
        const sea = !net.rails[edgeKey(d.route[i], d.route[i + 1])];
        const endX = a[0] + getShortestDeltaX(a[0] / f.k, b[0] / f.k) * f.k;
        if (sea) {
          g.save();
          g.setLineDash([5, 5]);
          g.strokeStyle = '#8ddaff';
          g.lineWidth = 2;
          g.beginPath();
          g.moveTo(a[0], a[1]);
          g.lineTo(endX, b[1]);
          g.stroke();
          g.restore();
        }
        const travel = sea ? (elapsed + 1) / 3 : 0.5;
        g.fillStyle = sea ? '#8ddaff' : '#ffdd7a';
        g.fillRect(a[0] + (endX - a[0]) * travel - 4, a[1] + (b[1] - a[1]) * travel - 4, 8, 8);
      }
    }
  }
}
