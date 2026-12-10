export function mapDetail(zoom: number) {
  if (zoom < 1.6) return 0;
  if (zoom < 2.5) return 1;
  if (zoom < 5) return 2;
  if (zoom < 12) return 3;
  return 4;
}

export const divisionCounterScale = (zoom: number) => Math.max(0.2, Math.min(1, 0.2 + (zoom - 1) / 8));
