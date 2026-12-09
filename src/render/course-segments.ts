import type { Coordinate } from '../types/world';
import { getShortestDeltaX, MAP_WIDTH } from '../utils/mapWrap';
import type { CameraFrame } from './types';

export function courseSegments(points: Coordinate[], camera: CameraFrame) {
  const segments = [];
  let lon = points[0]?.[0] ?? 0;
  for (let i = 1; i < points.length; i++) {
    const next = lon + getShortestDeltaX(lon, points[i][0]);
    for (const shift of [-MAP_WIDTH, 0, MAP_WIDTH]) {
      const x = (lon + 180 + shift) * camera.k + camera.tx,
        endX = (next + 180 + shift) * camera.k + camera.tx;
      const y = (90 - points[i - 1][1]) * camera.k + camera.ty,
        endY = (90 - points[i][1]) * camera.k + camera.ty;
      if (
        Math.max(x, endX) < 0 ||
        Math.min(x, endX) > camera.width ||
        Math.max(y, endY) < 0 ||
        Math.min(y, endY) > camera.height
      )
        continue;
      segments.push({ x, y, endX, endY, last: i === points.length - 1 });
    }
    lon = next;
  }
  return segments;
}
