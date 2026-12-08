import type { UiContext } from '../ui/context';
import type { CameraFrame } from './types';
import { MAP_WIDTH, getShortestDeltaX } from '../utils/mapWrap';

export function drawSeaSupplyLines(g: CanvasRenderingContext2D, frame: CameraFrame, ctx: UiContext) {
  const hits: NonNullable<UiContext['ui']['seaSupplyHits']> = [];
  ctx.ui.seaSupplyHits = hits;
  const { state, nationId } = ctx.construction;
  const drawn = new Set<string>();
  g.save();
  g.lineCap = 'round';
  for (const d of Object.values(state.supply?.deliveries ?? {})) {
    if (d.nation !== nationId || !d.sea || drawn.has(d.sea.key)) continue;
    const { from, to, key } = d.sea;
    const a = ctx.index.provinces.get(from)?.center;
    const b = ctx.index.provinces.get(to)?.center;
    if (!a || !b) continue;
    drawn.add(key);
    const y = (90 - a[1]) * frame.k + frame.ty;
    const endY = (90 - b[1]) * frame.k + frame.ty;
    const dx = getShortestDeltaX(a[0], b[0]) * frame.k;
    for (const shift of [-MAP_WIDTH, 0, MAP_WIDTH]) {
      const x = (a[0] + 180 + shift) * frame.k + frame.tx;
      const endX = x + dx;
      if (
        Math.max(x, endX) < 0 ||
        Math.min(x, endX) > frame.width ||
        Math.max(y, endY) < 0 ||
        Math.min(y, endY) > frame.height
      )
        continue;
      hits.push({ key, from, to, x, y, endX, endY });
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(endX, endY);
      g.strokeStyle = '#142c43';
      g.lineWidth = 9;
      g.setLineDash([]);
      g.stroke();
      g.strokeStyle = '#8be3ff';
      g.lineWidth = 5;
      g.setLineDash([11, 6]);
      g.stroke();
    }
  }
  g.restore();
}
