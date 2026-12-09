import { seaGrid } from '../engine/sea-regions';
import type { Scene } from './scene';
const borders = new Path2D();
for (const line of seaGrid.boundaries) {
  const [first, ...rest] = line;
  if (!rest.length) continue;
  borders.moveTo(first[0] + 180, 90 - first[1]);
  for (let i = 0; i < rest.length - 1; i++) {
    const [x, y] = rest[i];
    const [nextX, nextY] = rest[i + 1];
    borders.quadraticCurveTo(x + 180, 90 - y, (x + nextX) / 2 + 180, 90 - (y + nextY) / 2);
  }
  const [x, y] = rest[rest.length - 1];
  borders.lineTo(x + 180, 90 - y);
}
export function drawSeaRegions(scene: Scene) {
  const g = scene.ctx;
  g.save();
  g.strokeStyle = '#77959988';
  g.lineWidth = 0.8 / scene.k;
  g.stroke(borders);
  if (scene.view.labels && scene.k / scene.baseScale >= 1.4) {
    g.fillStyle = '#a6c1c5';
    g.textAlign = 'center';
    g.font = `${12 / scene.k}px sans-serif`;
    seaGrid.seeds.forEach(([x, y], i) => g.fillText(seaGrid.names[i], 180 + x, 90 - y));
  }
  g.restore();
}
