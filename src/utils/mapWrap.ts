/** Map units are projected longitude degrees: x = longitude + 180. */
export const MAP_WIDTH = 360;
export const MIN_Z = 0;
export const MAX_Z = 180;
export const normalizeX = (x: number): number => ((x % MAP_WIDTH) + MAP_WIDTH) % MAP_WIDTH;
export function getShortestDeltaX(fromX: number, toX: number): number {
  return normalizeX(toX - fromX + MAP_WIDTH / 2) - MAP_WIDTH / 2;
}
export function getWrappedDistance(x1: number, z1: number, x2: number, z2: number): number {
  return Math.hypot(getShortestDeltaX(x1, x2), z2 - z1);
}
export function getGreatCircleDistanceKm(from: [number, number], to: [number, number]) {
  const radians = Math.PI / 180;
  const longitude = Math.sin((getShortestDeltaX(from[0], to[0]) * radians) / 2);
  const latitude = Math.sin(((to[1] - from[1]) * radians) / 2);
  const haversine =
    latitude ** 2 + Math.cos(from[1] * radians) * Math.cos(to[1] * radians) * longitude ** 2;
  return 12742 * Math.asin(Math.sqrt(Math.min(1, haversine)));
}
export function wrappedTarget(fromX: number, targetX: number): number {
  return fromX + getShortestDeltaX(fromX, targetX);
}
export function interpolateWrapped(
  from: [number, number],
  to: [number, number],
  t: number,
): [number, number] {
  const progress = Math.max(0, Math.min(1, t));
  return [
    normalizeX(from[0] + getShortestDeltaX(from[0], to[0]) * progress),
    from[1] + (to[1] - from[1]) * progress,
  ];
}
/** Unwrapped endpoints for a short movement arrow, replicated with each world chunk. */
export function wrappedSegment(
  from: [number, number],
  to: [number, number],
): [[number, number], [number, number]] {
  return [from, [wrappedTarget(from[0], to[0]), to[1]]];
}
export const withinWrappedRange = (from: [number, number], to: [number, number], range: number) =>
  getWrappedDistance(...from, ...to) <= range;
