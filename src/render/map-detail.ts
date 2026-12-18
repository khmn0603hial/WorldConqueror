export function mapDetail(zoom: number) {
  if (zoom < 1.6) return 0;
  if (zoom < 2.5) return 1;
  if (zoom < 5) return 2;
  if (zoom < 12) return 3;
  return 4;
}

export const divisionCounterScale = (zoom: number) => Math.min(1, zoom / 9);
export const showSupplyHubs = (zoom: number) => Math.round(zoom * 100) > 1180;
