import grid from '../data/sea-grid.json' with { type: 'json' };
import type { Coordinate } from '../types/world';
import { getShortestDeltaX, getWrappedDistance } from '../utils/mapWrap.ts';

export const seaGrid = grid;
const width = 180;
export function seaCenter(id: number): Coordinate {
  return [-179 + 2 * (id % width), 89 - 2 * Math.floor(id / width)];
}
function nearest(point: Coordinate) {
  let best = -1,
    distance = Infinity;
  for (let id = 0; id < grid.regions.length; id++) {
    if (grid.regions[id] === '.') continue;
    const [x, y] = seaCenter(id);
    const d = getShortestDeltaX(x, point[0]) ** 2 + (y - point[1]) ** 2;
    if (d < distance) {
      best = id;
      distance = d;
    }
  }
  return best;
}
const passages = new Map<number, number[]>();
// Narrow channels and canals below the navigation grid resolution.
const channels: [Coordinate, Coordinate][] = [
  [
    [9, 37],
    [15, 35],
  ],
  [
    [25, 35],
    [29, 35],
  ],
  [
    [25, 35],
    [25, 39],
  ],
  [
    [25, 39],
    [29, 41],
  ],
  [
    [29, 41],
    [33, 43],
  ],
  [
    [31, 33],
    [35, 25],
  ],
  [
    [-7, 35],
    [-3, 36],
  ],
  [
    [10, 58],
    [13, 55],
  ],
  [
    [26, 39],
    [30, 42],
  ],
  [
    [32, 32],
    [34, 28],
  ],
  [
    [43, 14],
    [45, 12],
  ],
  [
    [-80, 9],
    [-80, 7],
  ],
  [
    [-3, 50],
    [3, 52],
  ],
  [
    [101, 4],
    [105, 2],
  ],
  [
    [130, 34],
    [131, 36],
  ],
  [
    [53, 26],
    [58, 24],
  ],
  [
    [-73, -52],
    [-66, -55],
  ],
];
for (const [a, b] of channels) {
  const i = nearest(a),
    j = nearest(b);
  passages.set(i, [...(passages.get(i) ?? []), j]);
  passages.set(j, [...(passages.get(j) ?? []), i]);
}
const channelWest = nearest([-3, 50]);
const channelEast = nearest([3, 52]);
const channelTrack: Coordinate[] = [
  [-2.6, 49.8],
  [-1.7, 50.15],
  [0.35, 50.55],
  [1.5, 51.04],
  [2.1, 51.58],
];
const cache = new Map<string, Coordinate[]>();
export function seaCourse(a: Coordinate, b: Coordinate): Coordinate[] {
  const key = a.join(',') + '/' + b.join(',');
  const cached = cache.get(key);
  if (cached) return cached;
  const start = nearest(a),
    end = nearest(b);
  const prev = new Int32Array(grid.edges.length).fill(-1);
  const queue = [start];
  prev[start] = start;
  for (let k = 0; k < queue.length && prev[end] === -1; k++) {
    const id = queue[k],
      row = id - (id % width),
      mask = parseInt(grid.edges[id], 16);
    const neighbors = [
      row + ((id + 1) % width),
      id + width,
      row + ((id + width - 1) % width),
      id - width,
    ].filter((_, i) => mask & (1 << i));
    for (const next of [...neighbors, ...(passages.get(id) ?? [])]) {
      if (prev[next] !== -1) continue;
      prev[next] = id;
      queue.push(next);
    }
  }
  const path: Coordinate[] = [];
  if (prev[end] !== -1) {
    for (let id = end; id !== start; id = prev[id]) {
      path.push(seaCenter(id));
      if (prev[id] === channelWest && id === channelEast) path.push(...channelTrack.slice().reverse());
      if (prev[id] === channelEast && id === channelWest) path.push(...channelTrack);
    }
    path.push(seaCenter(start));
    path.reverse();
    path.unshift(a);
    path.push(b);
  }
  if (cache.size >= 512) cache.delete(cache.keys().next().value!);
  cache.set(key, path);
  return path;
}
export function seaDistance(a: Coordinate, b: Coordinate) {
  const path = seaCourse(a, b);
  return path.length
    ? path.slice(1).reduce((sum, p, i) => sum + getWrappedDistance(...path[i], ...p), 0)
    : Infinity;
}
