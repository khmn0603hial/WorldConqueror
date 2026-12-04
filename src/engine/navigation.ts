import type { Province, World } from '../types.ts';
import { getWrappedDistance, wrappedSegment, withinWrappedRange } from '../utils/mapWrap.ts';

const point = (province: Province): [number, number] => [
  province.center[0] + 180,
  90 - province.center[1],
];
/** Distances are map units (degrees in the current equirectangular projection), not kilometers. */
export const provinceDistance = (from: Province, to: Province) =>
  getWrappedDistance(...point(from), ...point(to));
export const operationWithinRange = (from: Province, to: Province, range: number) =>
  withinWrappedRange(point(from), point(to), range);
export const movementVector = (from: Province, to: Province) => wrappedSegment(point(from), point(to));
/** Adjacency remains a real shared-edge graph, including translated date-line edges from the builder. */
export function neighbors(world: World, province: Province) {
  const ids = new Set(province.neighborIds);
  return world.provinces.filter((p) => ids.has(p.id));
}
