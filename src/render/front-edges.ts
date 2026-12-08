import type { Coordinate, Province } from '../types/world';

const edges = new WeakMap<Province, Map<string, [Coordinate, Coordinate]>>();
const shared = new WeakMap<Province, WeakMap<Province, [Coordinate, Coordinate][]>>();
function outline(p: Province) {
  let result = edges.get(p);
  if (result) return result;
  result = new Map();
  const polygons = p.geometry.type === 'Polygon' ? [p.geometry.coordinates] : p.geometry.coordinates;
  for (const polygon of polygons)
    for (const ring of polygon)
      for (let i = 1; i < ring.length; i++) {
        const a = ring[i - 1],
          b = ring[i],
          key = (pt: Coordinate) => pt.map((x) => x.toFixed(4)).join(',');
        result.set([key(a), key(b)].sort().join('|'), [a, b]);
      }
  edges.set(p, result);
  return result;
}
export function frontEdges(p: Province, q: Province) {
  let cache = shared.get(p);
  if (!cache) {
    cache = new WeakMap();
    shared.set(p, cache);
  }
  const existing = cache.get(q);
  if (existing) return existing;
  const a = outline(p),
    b = outline(q),
    segments: [Coordinate, Coordinate][] = [];
  // Neighboring polygons may split one straight boundary at different vertices.
  const tolerance = 0.00015;
  for (const [key, edge] of a) {
    if (b.has(key)) {
      segments.push(edge);
      continue;
    }
    const [start, end] = edge;
    const dx = end[0] - start[0],
      dy = end[1] - start[1];
    const length = Math.hypot(dx, dy);
    if (!length) continue;
    const ux = dx / length,
      uy = dy / length;
    for (const [c, d] of b.values()) {
      const along = (p: Coordinate) => (p[0] - start[0]) * ux + (p[1] - start[1]) * uy;
      const across = (p: Coordinate) => Math.abs((p[0] - start[0]) * uy - (p[1] - start[1]) * ux);
      if (across(c) > tolerance || across(d) > tolerance) continue;
      const m = along(c),
        n = along(d);
      const lo = Math.max(0, Math.min(m, n)),
        hi = Math.min(length, Math.max(m, n));
      if (hi - lo > 1e-8)
        segments.push([
          [start[0] + lo * ux, start[1] + lo * uy],
          [start[0] + hi * ux, start[1] + hi * uy],
        ]);
    }
  }
  cache.set(q, segments);
  return segments;
}
