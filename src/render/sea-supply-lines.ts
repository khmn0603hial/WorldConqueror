import type { UiContext } from '../ui/context';
import type { CameraFrame } from './types';
import { courseSegments } from './course-segments';
import { seaCourse } from '../engine/sea-regions';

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
    for (const { x, y, endX, endY } of courseSegments(seaCourse(a, b), frame)) {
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
