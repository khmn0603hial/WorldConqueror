import { drawAppointmentPreview } from './appointment-preview';
import { assignedPeople } from '../engine/characters';
import { roleLabels } from '../data/characters';
import type { UiContext } from '../ui/context';
import type { CameraFrame } from './types';
import { MAP_WIDTH } from '../utils/mapWrap';
const marks = ['◇', '✦', '◉', '¤', '△'];
export function drawCharacterMarkers(g: CanvasRenderingContext2D, camera: CameraFrame, ctx: UiContext) {
  const id = ctx.construction.nationId;
  if (!id) return;
  drawAppointmentPreview(g, camera, ctx, id);
  const count = new Map<string, number>();
  g.save();
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = 'bold 15px sans-serif';
  for (const person of assignedPeople(ctx.construction.state, id)) {
    const region = ctx.index.states.get(person.stateId);
    if (!region) continue;
    const offset = count.get(region.id) ?? 0;
    count.set(region.id, offset + 1);
    const y = (90 - region.center[1]) * camera.k + camera.ty;
    if (y < -20 || y > camera.height + 20) continue;
    for (const wrap of [-MAP_WIDTH, 0, MAP_WIDTH]) {
      const x = (region.center[0] + 180 + wrap) * camera.k + camera.tx + offset * 19;
      if (x < -20 || x > camera.width + 20) continue;
      g.beginPath();
      g.arc(x, y, 9, 0, Math.PI * 2);
      g.fillStyle = '#26332a';
      g.fill();
      g.strokeStyle = '#efd696';
      g.stroke();
      g.fillStyle = '#fff0cb';
      g.fillText(marks[person.id] ?? roleLabels[person.role][0], x, y);
    }
  }
  g.restore();
}
