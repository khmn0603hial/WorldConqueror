import states from '../data/us-political-states.json';
import type { Geometry } from '../types/world';
import type { CameraFrame } from './types';
import { pathOf } from './geometry';

const paths = states.map((state) => pathOf(state.geometry as Geometry));
export function drawUsPolitics(g: CanvasRenderingContext2D, camera: CameraFrame) {
  for (const shift of [-360, 0, 360]) {
    const tx = camera.tx + camera.k * shift;
    if (tx + 55 * camera.k > camera.width || tx + 115 * camera.k < 0) continue;
    g.save();
    g.translate(tx, camera.ty);
    g.scale(camera.k, camera.k);
    g.lineWidth = 1 / camera.k;
    g.strokeStyle = '#e2d8bd';
    states.forEach((entry, i) => {
      g.fillStyle = entry.democrat ? '#386ca291' : '#a6444191';
      g.fill(paths[i], 'evenodd');
      g.stroke(paths[i]);
      if (camera.k / camera.baseScale < 3) return;
      const [left, south, right, north] = entry.bounds;
      g.fillStyle = '#fff0cd';
      g.textAlign = 'center';
      g.font = `bold ${11 / camera.k}px sans-serif`;
      g.fillText(entry.code, 180 + (left + right) / 2, 90 - (south + north) / 2);
    });
    g.restore();
  }
}
