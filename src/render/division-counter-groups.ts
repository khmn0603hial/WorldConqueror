import type { Corps } from '../types/army';

type Point = readonly [number, number];
type Cluster = { units: Corps[]; anchor: Point; x: number; y: number; mixed: boolean };
const radius = 52;

export function groupDivisionCounters(
  units: readonly Corps[],
  pointAt: (id: string) => Point,
  viewer?: string,
) {
  const buckets = new Map<string, Cluster[]>();
  const clusters: Cluster[] = [];
  for (const unit of units) {
    const keyForSide = viewer && unit.nation !== viewer ? unit.nation + ':' + unit.type : unit.nation;
    const point = pointAt(unit.location);
    const [x, y] = point;
    const column = Math.floor(x / radius),
      row = Math.floor(y / radius);
    let nearest: Cluster | undefined;
    let limit = radius ** 2;
    for (let dx = -1; dx <= 1; dx++)
      for (let dy = -1; dy <= 1; dy++)
        for (const cluster of buckets.get(`${keyForSide}:${column + dx}:${row + dy}`) ?? []) {
          const distance = (cluster.anchor[0] - x) ** 2 + (cluster.anchor[1] - y) ** 2;
          if (distance > limit) continue;
          nearest = cluster;
          limit = distance;
        }
    if (nearest) {
      nearest.units.push(unit);
      nearest.x += x;
      nearest.y += y;
      nearest.mixed ||= unit.type !== nearest.units[0].type;
    } else {
      const cluster = { units: [unit], anchor: point, x, y, mixed: false };
      const key = `${keyForSide}:${column}:${row}`;
      const within = buckets.get(key) ?? [];
      within.push(cluster);
      buckets.set(key, within);
      clusters.push(cluster);
    }
  }
  return clusters;
}
