import type { Coordinate, World } from '../types';
import type { Scene } from './scene';

interface CountryLabel {
  name: string;
  start: Coordinate;
  end: Coordinate;
  depth: number;
}

function latitudeBand(rings: Coordinate[][], longitude: number) {
  const crossings: number[] = [];
  for (const ring of rings) {
    for (let i = 0; i < ring.length; i++) {
      const [x, y] = ring[i];
      const [nextX, nextY] = ring[(i + 1) % ring.length];
      if (x <= longitude === nextX <= longitude) continue;
      crossings.push(y + ((longitude - x) * (nextY - y)) / (nextX - x));
    }
  }
  crossings.sort((a, b) => a - b);
  let latitude = 0,
    depth = 0;
  for (let i = 1; i < crossings.length; i += 2) {
    const span = crossings[i] - crossings[i - 1];
    if (span <= depth) continue;
    depth = span;
    latitude = (crossings[i] + crossings[i - 1]) / 2;
  }
  return { latitude, depth };
}

export function layoutCountryLabels(world: World): CountryLabel[] {
  const layouts: CountryLabel[] = [];
  for (const country of world.countries) {
    const geometry = country.geometry;
    if (!geometry) continue;
    const polygons = geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates;
    // Each contiguous territory is fitted independently, including overseas enclaves.
    for (const rings of polygons) {
      let west = 180,
        east = -180;
      for (const [x] of rings[0]) {
        west = Math.min(west, x);
        east = Math.max(east, x);
      }
      if (east - west < 0.55) continue;
      const mid = (west + east) / 2;
      const samples = Array.from({ length: 19 }, (_, i) => {
        const x = west + ((east - west) * (i + 1)) / 20;
        return { x, ...latitudeBand(rings, x) };
      }).filter(({ depth }) => depth > 0);
      const weight = samples.reduce((sum, p) => sum + p.depth, 0);
      if (!weight) continue;
      const meanX = samples.reduce((sum, p) => sum + p.depth * p.x, 0) / weight;
      const meanY = samples.reduce((sum, p) => sum + p.depth * p.latitude, 0) / weight;
      const variance = samples.reduce((sum, p) => sum + p.depth * (p.x - meanX) ** 2, 0);
      const covariance = samples.reduce(
        (sum, p) => sum + p.depth * (p.x - meanX) * (p.latitude - meanY),
        0,
      );
      const slope = Math.max(-0.6, Math.min(0.6, variance ? covariance / variance : 0));
      const pivot = samples.reduce((best, p) =>
        p.depth / (1 + Math.abs(p.x - mid) / (east - west)) >
        best.depth / (1 + Math.abs(best.x - mid) / (east - west))
          ? p
          : best,
      );
      const onLine = (x: number) => pivot.latitude + (x - pivot.x) * slope;
      const stride = (east - west) / 48;
      const extend = (direction: number) => {
        let x = pivot.x;
        for (let step = 1; step <= 48; step++) {
          const next = pivot.x + step * stride * direction;
          if (next <= west || next >= east) break;
          const band = latitudeBand(rings, next);
          if (!band.depth || Math.abs(onLine(next) - band.latitude) > band.depth * 0.43) break;
          x = next;
        }
        return x;
      };
      const from = extend(-1),
        to = extend(1);
      if (to - from < 0.55) continue;
      layouts.push({
        name: country.name,
        start: [from, onLine(from)],
        end: [to, onLine(to)],
        depth: pivot.depth,
      });
    }
  }
  return layouts;
}

export function drawCountryLabels(scene: Scene, zoom: number) {
  if (zoom >= 9) return;
  const ctx = scene.ctx;
  ctx.save();
  ctx.globalAlpha = Math.min(1, (9 - zoom) / 2);
  for (const label of scene.countryLabels) {
    const [x, y] = scene.screenPoint(label.start);
    const [tx, ty] = scene.screenPoint(label.end);
    if (tx < 0 || x > scene.width || Math.max(y, ty) < 0 || Math.min(y, ty) > scene.height) continue;
    const letters = Array.from(label.name);
    const length = Math.hypot(tx - x, ty - y);
    const size = Math.min(34, label.depth * scene.k * 0.34, length / (letters.length * 1.36));
    if (size < 9) continue;
    const spacing = Math.min(size * 2.4, length / letters.length);
    ctx.save();
    ctx.translate((x + tx) / 2, (y + ty) / 2);
    ctx.rotate(Math.atan2(ty - y, tx - x));
    ctx.font = `700 ${size}px "Malgun Gothic", sans-serif`;
    ctx.lineWidth = 2.6;
    ctx.strokeStyle = '#1c2529e6';
    ctx.fillStyle = '#fff7df';
    for (let i = 0; i < letters.length; i++) {
      const offset = (i - (letters.length - 1) / 2) * spacing;
      ctx.strokeText(letters[i], offset, 0);
      ctx.fillText(letters[i], offset, 0);
    }
    ctx.restore();
  }
  ctx.restore();
}
