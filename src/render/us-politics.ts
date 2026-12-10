import states from '../data/us-political-states.json';
import type { Geometry } from '../types/world';
import type { CameraFrame } from './types';
import { pathOf } from './geometry';

const paths = states.map((state) => pathOf(state.geometry as Geometry));
export function drawUsPolitics(g: CanvasRenderingContext2D, camera: CameraFrame) {
  for (const shift of [-360, 0, 360]) {
    const tx = camera.tx + camera.k * (shift + 180);
    if (tx - 125 * camera.k > camera.width || tx - 66 * camera.k < 0) continue;
    states.forEach((entry, i) => {
      const [left, south, right, north] = entry.bounds;
      if (
        tx + right * camera.k < 0 ||
        tx + left * camera.k > camera.width ||
        (90 - north) * camera.k + camera.ty > camera.height ||
        (90 - south) * camera.k + camera.ty < 0
      )
        return;
      g.save();
      g.translate(camera.tx + camera.k * shift, camera.ty);
      g.scale(camera.k, camera.k);
      g.lineWidth = 1 / camera.k;
      g.strokeStyle = '#e2d8bd';
      g.stroke(paths[i]);
      g.restore();

      const x = tx + ((left + right) * camera.k) / 2;
      const y = camera.ty + (90 - (south + north) / 2) * camera.k;
      const radius = Math.min(21, Math.max(3, Math.min(north - south, right - left) * camera.k * 0.24));
      const start = -Math.PI / 2;
      const angle = start + Math.PI * 2 * entry.democratShare;
      for (const [from, to, color] of [
        [start, angle, '#558cbb'],
        [angle, start + Math.PI * 2, '#b75249'],
      ] as const) {
        g.beginPath();
        g.moveTo(x, y);
        g.arc(x, y, radius, from, to);
        g.closePath();
        g.fillStyle = color;
        g.fill();
      }
      g.beginPath();
      g.arc(x, y, radius, 0, Math.PI * 2);
      g.strokeStyle = '#f3dfac';
      g.lineWidth = 1;
      g.stroke();
      if (radius >= 8) {
        g.fillStyle = '#fff0cd';
        g.textAlign = 'center';
        g.font = 'bold 9px sans-serif';
        g.fillText(entry.code, x, y + radius + 10);
      }
    });
  }
}
