import { seaCenter, seaGrid } from '../engine/sea-regions';
import type { Scene } from './scene';
const borders = new Path2D();
for (let id = 0; id < seaGrid.regions.length; id++) {
  const region = seaGrid.regions[id];
  if (region === '.') continue;
  const [lon, lat] = seaCenter(id),
    x = lon + 180,
    y = 90 - lat;
  const east = id - (id % 180) + ((id + 1) % 180);
  if (seaGrid.regions[east] !== '.' && seaGrid.regions[east] !== region) {
    borders.moveTo(x + 1, y - 1);
    borders.lineTo(x + 1, y + 1);
  }
  const south = seaGrid.regions[id + 180];
  if (south && south !== '.' && south !== region) {
    borders.moveTo(x - 1, y + 1);
    borders.lineTo(x + 1, y + 1);
  }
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
