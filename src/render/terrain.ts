import type { Scene } from './scene';
import { project } from './types';
export function drawTerrain(scene: Scene, zoom: number) {
  const ctx = scene.ctx;
  if (zoom >= 2.5 || scene.view.lens === 'terrain')
    for (let i = 0; i < scene.world.terrain.mountains.length; i++) {
      const m = scene.world.terrain.mountains[i];
      if (!scene.visible(m.bounds)) continue;
      ctx.fillStyle = '#3d382c30';
      ctx.fill(scene.mountainPaths[i], 'evenodd');
      if (zoom > 2) {
        ctx.save();
        ctx.clip(scene.mountainPaths[i], 'evenodd');
        ctx.strokeStyle = '#ece3c54d';
        ctx.lineWidth = 0.65 / scene.k;
        const step = Math.max(0.18, 11 / scene.k),
          b = m.bounds;
        ctx.beginPath();
        const [vx0, vy0] = [(0 - scene.tx) / scene.k - 180, 90 - (scene.height - scene.ty) / scene.k],
          [vx1, vy1] = [(scene.width - scene.tx) / scene.k - 180, 90 - (0 - scene.ty) / scene.k];
        for (let x = Math.ceil(Math.max(b[0], vx0) / step) * step; x < Math.min(b[2], vx1); x += step)
          for (
            let y = Math.ceil(Math.max(b[1], vy0) / step) * step;
            y < Math.min(b[3], vy1);
            y += step
          ) {
            const [px, py] = project([x, y]);
            ctx.moveTo(px - step * 0.3, py);
            ctx.lineTo(px, py - step * 0.45);
            ctx.lineTo(px + step * 0.3, py);
          }
        ctx.stroke();
        ctx.restore();
      }
    }
  if (zoom < 2.5) return;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (let i = 0; i < scene.world.terrain.rivers.length; i++) {
    const r = scene.world.terrain.rivers[i];
    if (!scene.visible(r.bounds) || (zoom < 2 && r.rank > 3) || (zoom < 5 && r.rank > 5)) continue;
    ctx.strokeStyle = '#79b6c8';
    ctx.lineWidth = (r.rank < 3 ? 3 : 2) / scene.k;
    ctx.stroke(scene.riverPaths[i]);
  }
  ctx.lineCap = 'butt';
  ctx.lineJoin = 'miter';
}
export function drawTerrainLabels(scene: Scene, zoom: number) {
  if (zoom < 4) return;
  const ctx = scene.ctx;
  ctx.font = 'italic 11px "Malgun Gothic",sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#e4dfc6a0';
  if (scene.view.lens === 'terrain')
    for (const m of scene.world.terrain.mountains) {
      if (!scene.visible(m.bounds) || (m.bounds[2] - m.bounds[0]) * scene.k < 100) continue;
      const [x, y] = scene.screenPoint(m.center);
      ctx.fillText(m.name, x, y);
    }
  if (zoom < 8) return;
  ctx.fillStyle = '#b8e4f2';
  for (const r of scene.world.terrain.rivers) {
    if (!scene.visible(r.bounds) || r.rank > 4) continue;
    const lines = r.geometry.type === 'LineString' ? [r.geometry.coordinates] : r.geometry.coordinates;
    const line = lines[0],
      p = line[Math.floor(line.length / 2)];
    if (p) {
      const [x, y] = scene.screenPoint(p);
      ctx.fillText(r.name, x, y - 7);
    }
  }
}
