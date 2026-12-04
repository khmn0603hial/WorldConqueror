/** Wheel deltas normalized for pixels/lines/pages and bounded per physical event. */
export function wheelPixels(delta: number, mode: number, limit = 48) {
  const pixels = delta * (mode === 1 ? 16 : mode === 2 ? 400 : 1);
  return Math.sign(pixels) * Math.min(limit, Math.abs(pixels) * 0.45);
}
