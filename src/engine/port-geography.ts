import { PORTS_1930 } from '../data/ports-1930.ts';
import type { Province, World } from '../types/world';
import { getShortestDeltaX } from '../utils/mapWrap.ts';

function coastalDistance(p: Province, longitude: number, latitude: number) {
  const x = (lon: number) => getShortestDeltaX(longitude, lon) * Math.cos((latitude * Math.PI) / 180);
  let best = Infinity;
  const polygons = p.geometry.type === 'Polygon' ? [p.geometry.coordinates] : p.geometry.coordinates;
  for (const rings of polygons) {
    let inside = false;
    for (const ring of rings) {
      for (let i = 1; i < ring.length; i++) {
        const ax = x(ring[i - 1][0]),
          ay = ring[i - 1][1] - latitude;
        const bx = x(ring[i][0]),
          by = ring[i][1] - latitude;
        const dx = bx - ax,
          dy = by - ay;
        if (ay > 0 !== by > 0 && ax - (ay * dx) / dy > 0) inside = !inside;
        const t = Math.max(0, Math.min(1, -(ax * dx + ay * dy) / (dx * dx + dy * dy || 1)));
        best = Math.min(best, Math.hypot(ax + t * dx, ay + t * dy));
      }
    }
    if (inside) return 0;
  }
  return best;
}

export function historicalPorts(world: World, coast: ReadonlySet<string>) {
  const ports = new Map<string, string>();
  const provinces = world.provinces.filter((p) => coast.has(p.id) && p.ownerId !== 'SWI');
  for (const [owners, name, longitude, latitude] of PORTS_1930) {
    const tags = owners.split('/');
    let best = 1.05;
    let id: string | undefined;
    for (const p of provinces) {
      const [west, south, east, north] = p.bounds;
      if (
        !tags.includes(p.ownerId) ||
        latitude < south - 1.5 ||
        latitude > north + 1.5 ||
        (east - west < 180 && (longitude < west - 3 || longitude > east + 3))
      )
        continue;
      const distance =
        coastalDistance(p, longitude, latitude) +
        0.0001 * Math.hypot(getShortestDeltaX(longitude, p.center[0]), latitude - p.center[1]);
      if (distance < best) {
        best = distance;
        id = p.id;
      }
    }
    if (id && !ports.has(id)) ports.set(id, name);
  }
  return ports;
}
