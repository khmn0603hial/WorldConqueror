import type { Coordinate, World } from '../types';

export interface CountryLabel {
  nation: string;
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
        nation: country.id,
        start: [from, onLine(from)],
        end: [to, onLine(to)],
        depth: pivot.depth,
      });
    }
  }
  return layouts;
}

export function paintCountryLabels(
  ctx: CanvasRenderingContext2D,
  labels: CountryLabel[],
  point: (p: Coordinate) => Coordinate,
  width: number,
  height: number,
  k: number,
  zoom: number,
) {
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.globalAlpha = Math.min(1, (16 - zoom) / 2);
  const placed: number[][] = [];
  const longest = [...labels].sort((a, b) => b.end[0] - b.start[0] - (a.end[0] - a.start[0]));
  for (const label of longest) {
    const [x, y] = point(label.start),
      [tx, ty] = point(label.end);
    if (tx < x || tx < 0 || x > width || Math.max(y, ty) < 0 || Math.min(y, ty) > height) continue;
    const letters = Array.from(label.name);
    const length = Math.hypot(tx - x, ty - y);
    const size = Math.min(34, label.depth * k * 0.34, length / (letters.length * 1.36));
    if (size < 9) continue;
    const spacing = Math.min(size * 2.4, length / letters.length);
    const midpointX = (x + tx) / 2,
      midpointY = (y + ty) / 2;
    const angle = Math.atan2(ty - y, tx - x),
      text = (letters.length - 1) * spacing + size;
    const w = (Math.abs(Math.cos(angle)) * text + Math.abs(Math.sin(angle)) * size) / 2 + 4;
    const h = (Math.abs(Math.sin(angle)) * text + Math.abs(Math.cos(angle)) * size) / 2 + 4;
    const bounds = [midpointX - w, midpointY - h, midpointX + w, midpointY + h];
    if (placed.some((a) => a[0] < bounds[2] && a[2] > bounds[0] && a[1] < bounds[3] && a[3] > bounds[1]))
      continue;
    placed.push(bounds);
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
