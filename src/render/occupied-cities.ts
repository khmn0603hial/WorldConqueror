import type { UiContext } from '../ui/context';
import type { CameraFrame } from './types';
import { drawCityMarker } from './city-marker';
import { isCityVisible } from './city-visibility';
import { MAP_WIDTH } from '../utils/mapWrap';
export function drawOccupiedCities(g: CanvasRenderingContext2D, f: CameraFrame, ctx: UiContext) {
  if (!ctx.ui.cities) return;
  const zoom = f.k / f.baseScale;
  const period = MAP_WIDTH * f.k;
  g.save();
  g.textAlign = 'left';
  g.textBaseline = 'middle';
  for (const id of Object.keys(ctx.construction.state.army?.control ?? {})) {
    const province = ctx.index.provinces.get(id);
    const city = province?.cityId ? ctx.index.cities.get(province.cityId) : undefined;
    if (!city || !isCityVisible(city, zoom)) continue;
    const [lng, lat] = city.mapCoordinate,
      base = (lng + 180) * f.k + f.tx,
      y = (90 - lat) * f.k + f.ty;
    if (y < 0 || y > f.height) continue;
    for (const offset of [-period, 0, period]) {
      const x = base + offset;
      if (x < 0 || x > f.width) continue;
      drawCityMarker(g, x, y, !!city.capital, city.role === 'minor' && !city.capital ? 0 : zoom);
      if (
        !ctx.ui.labels ||
        (zoom < 2.8 &&
          !city.capital &&
          !['london', 'berlin', 'moscow', 'tokyo', 'new-york', 'shanghai', 'cairo', 'sydney'].includes(
            city.id,
          ))
      )
        continue;
      g.font = `${city.role === 'minor' ? 10 : 12}px "Malgun Gothic",sans-serif`;
      g.lineWidth = 3;
      g.strokeStyle = '#26322d';
      g.fillStyle = '#f1ead6';
      g.strokeText(city.name, x + 7, y);
      g.fillText(city.name, x + 7, y);
    }
  }
  g.restore();
}
