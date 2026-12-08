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
  for (const [key, edge] of a) if (b.has(key)) segments.push(edge);
  if (!segments.length) {
    let best = Infinity,
      nearest: [Coordinate, Coordinate] | undefined;
    for (const edge of a.values()) {
      const d = Math.hypot(
        (edge[0][0] + edge[1][0]) / 2 - q.center[0],
        (edge[0][1] + edge[1][1]) / 2 - q.center[1],
      );
      if (d < best) {
        best = d;
        nearest = edge;
      }
    }
    if (nearest) segments.push(nearest);
  }
  cache.set(q, segments);
  return segments;
}
