import type { Geometry } from '../types';
import { project } from './types';

export function pathOf(geometry: Geometry, tolerance = 0): Path2D {
  const path = new Path2D();
  const polygons = geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates;
  for (const polygon of polygons)
    for (const ring of polygon) {
      let last = ring[0];
      ring.forEach((point, i) => {
        if (i && i < ring.length - 1 && Math.hypot(point[0] - last[0], point[1] - last[1]) < tolerance)
          return;
        last = point;
        const [x, y] = project(point);
        if (i) path.lineTo(x, y);
        else path.moveTo(x, y);
      });
      path.closePath();
    }
  return path;
}
